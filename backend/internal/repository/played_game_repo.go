package repository

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/kumquat/backend/internal/models"
)

// Un import sans nouvelle depuis ce délai est tenu pour mort (serveur redémarré en route) : on peut le relancer.
const staleImportAfter = 5 * time.Minute

type PostgresPlayedGameRepo struct {
	pool *pgxpool.Pool
}

func NewPostgresPlayedGameRepo(pool *pgxpool.Pool) *PostgresPlayedGameRepo {
	return &PostgresPlayedGameRepo{pool: pool}
}

// SaveGames enregistre un lot de parties et rend combien sont nouvelles. Une partie déjà importée reçoit ses coups et
// les champs ajoutés depuis, jamais sa couleur, son score, son jour ni son ordre d'arrivée, dont dépend son rang.
func (r *PostgresPlayedGameRepo) SaveGames(ctx context.Context, userID string, games []models.FullGame) (int, error) {
	if len(games) == 0 {
		return 0, nil
	}
	batch := &pgx.Batch{}
	for _, game := range games {
		// Une partie Chess.com n'entre que si le compte est encore lié : un import en cours ne ramène pas celles d'un compte retiré.
		batch.Queue(
			`INSERT INTO played_games (user_id, source, source_id, color, moves, score, rating, played_at,
			   clocks, time_initial, time_increment, speed, termination, opponent_rating)
			 SELECT $1::uuid, $2::varchar, $3::varchar, $4::varchar, $5::text, $6::real, $7::integer, $8::date,
			   $9::integer[], $10::integer, $11::integer, $12::varchar, $13::varchar, $14::integer
			 WHERE $2::varchar <> 'chesscom' OR EXISTS (SELECT 1 FROM chesscom_accounts WHERE user_id = $1::uuid FOR KEY SHARE)
			 ON CONFLICT (user_id, source, source_id) DO UPDATE SET
			   moves = EXCLUDED.moves, clocks = EXCLUDED.clocks, time_initial = EXCLUDED.time_initial,
			   time_increment = EXCLUDED.time_increment, speed = EXCLUDED.speed, termination = EXCLUDED.termination,
			   opponent_rating = EXCLUDED.opponent_rating
			 WHERE (played_games.moves, played_games.clocks, played_games.time_initial, played_games.time_increment,
			   played_games.speed, played_games.termination, played_games.opponent_rating)
			   IS DISTINCT FROM (EXCLUDED.moves, EXCLUDED.clocks, EXCLUDED.time_initial, EXCLUDED.time_increment,
			   EXCLUDED.speed, EXCLUDED.termination, EXCLUDED.opponent_rating)
			 RETURNING xmax = 0`,
			userID, game.Source, game.SourceID, game.Color, game.Moves, game.Score, game.Rating, game.PlayedAt,
			game.Clocks, game.Initial, game.Increment, game.Speed, game.Termination, game.OpponentRating,
		)
	}
	results := r.pool.SendBatch(ctx, batch)
	added := 0
	for range games {
		// xmax nul : la ligne vient d'être insérée, pas mise à jour. Aucune ligne : une partie connue inchangée (chaque
		// visite relit le mois Chess.com en cours), ou d'un compte Chess.com retiré.
		var inserted bool
		err := results.QueryRow().Scan(&inserted)
		if errors.Is(err, pgx.ErrNoRows) {
			continue
		}
		if err != nil {
			_ = results.Close()
			return 0, fmt.Errorf("save played games: %w", err)
		}
		if inserted {
			added++
		}
	}
	if err := results.Close(); err != nil {
		return 0, fmt.Errorf("save played games: %w", err)
	}
	return added, nil
}

// LastPlayedOn rend le jour de la partie la plus récente d'une source, vide s'il n'y en a pas.
func (r *PostgresPlayedGameRepo) LastPlayedOn(ctx context.Context, userID, source string) (string, error) {
	var day *string
	if err := r.pool.QueryRow(ctx,
		`SELECT to_char(MAX(played_at), 'YYYY-MM-DD') FROM played_games WHERE user_id = $1 AND source = $2`, userID, source,
	).Scan(&day); err != nil {
		return "", fmt.Errorf("last played game: %w", err)
	}
	if day == nil {
		return "", nil
	}
	return *day, nil
}

// ListGames rend les parties telles que l'app les lit depuis le début : leurs 80 premiers demi-coups, sans pendules.
func (r *PostgresPlayedGameRepo) ListGames(ctx context.Context, userID string) ([]models.PlayedGame, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT source, source_id, color, moves, score, rating, to_char(played_at, 'YYYY-MM-DD')
		 FROM played_games WHERE user_id = $1 ORDER BY played_at, seq`,
		userID,
	)
	if err != nil {
		return nil, fmt.Errorf("list played games: %w", err)
	}
	defer rows.Close()
	games := []models.PlayedGame{}
	for rows.Next() {
		var game models.PlayedGame
		if err := rows.Scan(&game.Source, &game.SourceID, &game.Color, &game.Moves, &game.Score, &game.Rating, &game.PlayedAt); err != nil {
			return nil, fmt.Errorf("scan played game: %w", err)
		}
		game.Moves = firstPlies(game.Moves, models.PlayedGameListPlies)
		games = append(games, game)
	}
	return games, rows.Err()
}

func firstPlies(moves string, count int) string {
	end := 0
	for range count {
		next := strings.IndexByte(moves[end:], ' ')
		if next < 0 {
			return moves
		}
		end += next + 1
	}
	return moves[:end-1]
}

const fullGameColumns = `source, source_id, color, moves, clocks, time_initial, time_increment, speed, termination,
	score, rating, opponent_rating, to_char(played_at, 'YYYY-MM-DD')`

// FullGames rend les parties entières du joueur parmi `keys`, dans l'ordre de la liste des parties.
func (r *PostgresPlayedGameRepo) FullGames(ctx context.Context, userID string, keys []models.GameKey) ([]models.FullGame, error) {
	sources := make([]string, len(keys))
	ids := make([]string, len(keys))
	for i, key := range keys {
		sources[i], ids[i] = key.Source, key.SourceID
	}
	return r.fullGames(ctx,
		`SELECT `+fullGameColumns+` FROM played_games
		 WHERE user_id = $1 AND (source, source_id) IN (SELECT * FROM unnest($2::text[], $3::text[]))
		 ORDER BY played_at, seq`,
		userID, sources, ids,
	)
}

// SeriousGamesSince rend les parties sérieuses entières du joueur jouées depuis `day` compris.
func (r *PostgresPlayedGameRepo) SeriousGamesSince(ctx context.Context, userID, day string) ([]models.FullGame, error) {
	return r.fullGames(ctx,
		`SELECT `+fullGameColumns+` FROM played_games
		 WHERE user_id = $1 AND played_at >= $2::date AND time_initial >= $3
		 ORDER BY played_at, seq`,
		userID, day, models.SeriousGameMinInitial,
	)
}

func (r *PostgresPlayedGameRepo) fullGames(ctx context.Context, query string, args ...any) ([]models.FullGame, error) {
	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("list full games: %w", err)
	}
	defer rows.Close()
	games := []models.FullGame{}
	for rows.Next() {
		var game models.FullGame
		if err := rows.Scan(&game.Source, &game.SourceID, &game.Color, &game.Moves, &game.Clocks, &game.Initial,
			&game.Increment, &game.Speed, &game.Termination, &game.Score, &game.Rating, &game.OpponentRating, &game.PlayedAt,
		); err != nil {
			return nil, fmt.Errorf("scan full game: %w", err)
		}
		games = append(games, game)
	}
	return games, rows.Err()
}

// GetImport rend l'état du dernier import, ou nil s'il n'y en a jamais eu.
func (r *PostgresPlayedGameRepo) GetImport(ctx context.Context, userID string) (*models.PlayedGameImport, error) {
	var state models.PlayedGameImport
	var message *string
	var updatedAt time.Time
	err := r.pool.QueryRow(ctx,
		`SELECT status, imported, error, started_at, updated_at, finished_at, first_done_at FROM played_game_imports WHERE user_id = $1`,
		userID,
	).Scan(&state.Status, &state.Imported, &message, &state.StartedAt, &updatedAt, &state.FinishedAt, &state.FirstDoneAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get played game import: %w", err)
	}
	if message != nil {
		state.Error = *message
	}
	if state.Status == models.PlayedGameImportRunning && time.Since(updatedAt) > staleImportAfter {
		state.Status = models.PlayedGameImportFailed
		state.Error = "the import stopped before the end"
	}
	return &state, nil
}

// StartImport passe l'import à « en cours » ; false si un import vivant tourne déjà.
func (r *PostgresPlayedGameRepo) StartImport(ctx context.Context, userID string) (bool, error) {
	tag, err := r.pool.Exec(ctx,
		`INSERT INTO played_game_imports (user_id, status, imported, started_at, updated_at)
		 VALUES ($1, 'running', 0, NOW(), NOW())
		 ON CONFLICT (user_id) DO UPDATE
		 SET status = 'running', imported = 0, error = NULL, started_at = NOW(), updated_at = NOW(), finished_at = NULL
		 WHERE played_game_imports.status <> 'running' OR played_game_imports.updated_at < NOW() - $2::interval`,
		userID, staleImportAfter.String(),
	)
	if err != nil {
		return false, fmt.Errorf("start played game import: %w", err)
	}
	return tag.RowsAffected() == 1, nil
}

func (r *PostgresPlayedGameRepo) UpdateProgress(ctx context.Context, userID string, imported int) error {
	if _, err := r.pool.Exec(ctx,
		`UPDATE played_game_imports SET imported = $2, updated_at = NOW() WHERE user_id = $1`,
		userID, imported,
	); err != nil {
		return fmt.Errorf("update played game import: %w", err)
	}
	return nil
}

// FullGamesDone dit si un import a déjà lu les parties du joueur en entier jusqu'au bout.
func (r *PostgresPlayedGameRepo) FullGamesDone(ctx context.Context, userID string) (bool, error) {
	var done bool
	err := r.pool.QueryRow(ctx,
		`SELECT full_games_at IS NOT NULL FROM played_game_imports WHERE user_id = $1`, userID,
	).Scan(&done)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("get full games mark: %w", err)
	}
	return done, nil
}

// FinishImport : un import fini sans échec pose la marque des parties lues en entier.
func (r *PostgresPlayedGameRepo) FinishImport(ctx context.Context, userID string, imported int, failure string, born bool) error {
	status := models.PlayedGameImportDone
	var message *string
	if failure != "" {
		status = models.PlayedGameImportFailed
		message = &failure
	}
	if _, err := r.pool.Exec(ctx,
		`UPDATE played_game_imports
		 SET status = $2::varchar, imported = $3, error = $4, updated_at = NOW(), finished_at = NOW(),
		     first_done_at = CASE WHEN $5 THEN COALESCE(first_done_at, NOW()) ELSE first_done_at END,
		     full_games_at = CASE WHEN $2::varchar = 'done' THEN COALESCE(full_games_at, NOW()) ELSE full_games_at END
		 WHERE user_id = $1`,
		userID, status, imported, message, born,
	); err != nil {
		return fmt.Errorf("finish played game import: %w", err)
	}
	return nil
}

// SeedImport marque l'import comme réussi le jour `on` : le répertoire d'un compte de dev naît ce jour-là, de parties
// qui ne viennent pas de Lichess.
func (r *PostgresPlayedGameRepo) SeedImport(ctx context.Context, userID string, imported int, on time.Time) error {
	if _, err := r.pool.Exec(ctx,
		`INSERT INTO played_game_imports (user_id, status, imported, started_at, updated_at, finished_at, first_done_at, full_games_at)
		 VALUES ($1, 'done', $2, $3, NOW(), $3, $3, $3)
		 ON CONFLICT (user_id) DO UPDATE
		 SET status = 'done', imported = $2, error = NULL, updated_at = NOW(), finished_at = $3, first_done_at = $3, full_games_at = $3`,
		userID, imported, on,
	); err != nil {
		return fmt.Errorf("seed played game import: %w", err)
	}
	return nil
}

// ChesscomUsername rend le compte Chess.com du joueur, vide s'il n'en a pas.
func (r *PostgresPlayedGameRepo) ChesscomUsername(ctx context.Context, userID string) (string, error) {
	var username string
	err := r.pool.QueryRow(ctx, `SELECT username FROM chesscom_accounts WHERE user_id = $1`, userID).Scan(&username)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("get chess.com account: %w", err)
	}
	return username, nil
}

func (r *PostgresPlayedGameRepo) LinkChesscom(ctx context.Context, userID, username string) (bool, error) {
	var kept string
	if err := r.pool.QueryRow(ctx,
		`INSERT INTO chesscom_accounts (user_id, username) VALUES ($1, $2)
		 ON CONFLICT (user_id) DO UPDATE SET username = chesscom_accounts.username
		 RETURNING username`,
		userID, username,
	).Scan(&kept); err != nil {
		return false, fmt.Errorf("link chess.com account: %w", err)
	}
	return strings.EqualFold(kept, username), nil
}

func (r *PostgresPlayedGameRepo) UnlinkChesscom(ctx context.Context, userID string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("unlink chess.com account: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	// Le compte d'abord : il attend la fin d'un lot en cours (FOR KEY SHARE), dont les parties sont alors effacées aussi.
	if _, err := tx.Exec(ctx, `DELETE FROM chesscom_accounts WHERE user_id = $1`, userID); err != nil {
		return fmt.Errorf("unlink chess.com account: %w", err)
	}
	if _, err := tx.Exec(ctx, `DELETE FROM played_games WHERE user_id = $1 AND source = 'chesscom'`, userID); err != nil {
		return fmt.Errorf("unlink chess.com account: %w", err)
	}
	return tx.Commit(ctx)
}
