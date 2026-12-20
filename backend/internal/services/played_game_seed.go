package services

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/kumquat/backend/internal/models"
)

// ErrSeedGame : une partie donnée à la connexion de dev ne se lit pas.
var ErrSeedGame = errors.New("invalid seeded game")

// CheckSeedGames valide les parties données à la connexion de dev, coup par coup comme celles d'un import, et les
// complète (source Lichess, identifiant par rang). Aucune n'est gardée si l'une ne se lit pas.
func CheckSeedGames(games []models.FullGame) error {
	for i := range games {
		if err := seededGame(&games[i], i); err != nil {
			return fmt.Errorf("%w: game %d: %s", ErrSeedGame, i+1, err)
		}
	}
	return nil
}

// Seed donne à un compte de dev ses parties, déjà passées par CheckSeedGames, et marque l'import réussi le jour
// `importedOn` : son répertoire naît ce jour-là, les parties d'après sont à vérifier.
func (s *PlayedGameImportService) Seed(ctx context.Context, userID string, games []models.FullGame, importedOn time.Time) error {
	for start := 0; start < len(games); start += playedGameBatch {
		if _, err := s.store.SaveGames(ctx, userID, games[start:min(start+playedGameBatch, len(games))]); err != nil {
			return err
		}
	}
	return s.store.SeedImport(ctx, userID, len(games), importedOn)
}

// seededGame complète une partie donnée à la main et refuse celle que l'app, ou la base, ne saurait pas lire.
func seededGame(game *models.FullGame, rank int) error {
	// Une partie Chess.com n'est gardée que si un compte Chess.com est lié : les parties de dev sont toutes « Lichess ».
	if game.Source == "" {
		game.Source = "lichess"
	}
	if game.Source != "lichess" {
		return errors.New("source must be lichess")
	}
	if game.SourceID == "" {
		game.SourceID = fmt.Sprintf("dev%d", rank+1)
	}
	if len(game.SourceID) > 40 {
		return errors.New("id is longer than 40 characters")
	}
	if game.Color != "white" && game.Color != "black" {
		return errors.New("color must be white or black")
	}
	if game.Score != 0 && game.Score != 0.5 && game.Score != 1 {
		return errors.New("score must be 0, 0.5 or 1")
	}
	// Postgres ne connaît pas l'an 0, que Go accepte.
	if day, err := time.Parse(time.DateOnly, game.PlayedAt); err != nil || day.Year() < 1 {
		return errors.New("playedAt must be a day, YYYY-MM-DD")
	}
	sans := strings.Fields(game.Moves)
	if !legalLine(sans) {
		return errors.New("moves must be legal SAN from the starting position")
	}
	game.Moves = strings.Join(sans, " ")
	if len(game.Clocks) != len(sans) {
		game.Clocks = nil
	}
	if game.Speed != nil && !playedGameSpeeds[*game.Speed] {
		return errors.New("speed must be blitz, rapid or classical")
	}
	if game.Termination != nil && !seedTerminations[*game.Termination] {
		return errors.New("termination must be checkmate, resignation, time, draw, abandonment or other")
	}
	return nil
}

var seedTerminations = map[string]bool{
	models.TerminationCheckmate: true, models.TerminationResignation: true, models.TerminationTime: true,
	models.TerminationDraw: true, models.TerminationAbandonment: true, models.TerminationOther: true,
}

// skipTokenStreamer ne lit rien chez Lichess pour le jeton des comptes de dev : leurs parties sont données à la
// connexion, et le pseudo d'un compte de dev peut être celui d'un vrai joueur.
type skipTokenStreamer struct {
	next  LichessGameStreamer
	token string
}

// SkipLichessToken rend un lecteur de parties qui ne demande rien à Lichess quand le jeton est `token`.
func SkipLichessToken(next LichessGameStreamer, token string) LichessGameStreamer {
	return skipTokenStreamer{next: next, token: token}
}

func (s skipTokenStreamer) StreamGames(ctx context.Context, username, token string, since int64, each func(LichessExportedGame) error) error {
	if token == s.token {
		return nil
	}
	return s.next.StreamGames(ctx, username, token, since, each)
}
