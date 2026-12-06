package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/kumquat/backend/internal/models"
)

type PostgresGameAnalysisRepo struct {
	pool *pgxpool.Pool
}

func NewPostgresGameAnalysisRepo(pool *pgxpool.Pool) *PostgresGameAnalysisRepo {
	return &PostgresGameAnalysisRepo{pool: pool}
}

// Analyses rend les analyses gardées pour ces parties du joueur ; une partie sans analyse est absente.
func (r *PostgresGameAnalysisRepo) Analyses(ctx context.Context, userID string, keys []models.GameKey) ([]models.GameAnalysis, error) {
	sources := make([]string, len(keys))
	ids := make([]string, len(keys))
	for i, key := range keys {
		sources[i], ids[i] = key.Source, key.SourceID
	}
	rows, err := r.pool.Query(ctx,
		`SELECT source, source_id, engine, positions, analysed_at FROM game_analyses
		 WHERE user_id = $1 AND (source, source_id) IN (SELECT * FROM unnest($2::text[], $3::text[]))`,
		userID, sources, ids,
	)
	if err != nil {
		return nil, fmt.Errorf("list game analyses: %w", err)
	}
	defer rows.Close()
	analyses := []models.GameAnalysis{}
	for rows.Next() {
		var analysis models.GameAnalysis
		if err := rows.Scan(&analysis.Source, &analysis.SourceID, &analysis.Engine, &analysis.Positions, &analysis.AnalysedAt); err != nil {
			return nil, fmt.Errorf("list game analyses: %w", err)
		}
		analyses = append(analyses, analysis)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list game analyses: %w", err)
	}
	return analyses, nil
}

// SaveAnalysis garde (ou remplace) l'analyse d'une partie du joueur : une position avant chaque coup, plus la dernière.
func (r *PostgresGameAnalysisRepo) SaveAnalysis(ctx context.Context, userID string, analysis models.GameAnalysis) error {
	positions, err := json.Marshal(analysis.Positions)
	if err != nil {
		return fmt.Errorf("save game analysis: %w", err)
	}
	// Une seule requête : le compte des coups et l'écriture lisent la même version de la partie. Un import qui la complète
	// ensuite laisse une analyse trop courte, que l'app reconnaît (positions ≠ coups + 1) et refait.
	var plies int
	var saved bool
	err = r.pool.QueryRow(ctx,
		`WITH game AS (
			SELECT cardinality(string_to_array(moves, ' ')) AS plies FROM played_games
			WHERE user_id = $1 AND source = $2 AND source_id = $3
			FOR KEY SHARE
		), saved AS (
			INSERT INTO game_analyses (user_id, source, source_id, engine, positions, analysed_at)
			SELECT $1, $2, $3, $4, $5, NOW() FROM game WHERE plies + 1 = $6
			ON CONFLICT (user_id, source, source_id)
			DO UPDATE SET engine = EXCLUDED.engine, positions = EXCLUDED.positions, analysed_at = NOW()
			RETURNING 1
		)
		SELECT plies, EXISTS (SELECT 1 FROM saved) FROM game`,
		userID, analysis.Source, analysis.SourceID, analysis.Engine, positions, len(analysis.Positions),
	).Scan(&plies, &saved)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrGameNotFound
	}
	if err != nil {
		return fmt.Errorf("save game analysis: %w", err)
	}
	if !saved {
		return ErrAnalysisDoesNotMatch
	}
	return nil
}
