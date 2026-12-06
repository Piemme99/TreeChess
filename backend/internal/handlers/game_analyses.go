package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"strings"

	"github.com/labstack/echo/v5"

	"github.com/kumquat/backend/internal/models"
	"github.com/kumquat/backend/internal/repository"
)

// Une partie de 1 000 demi-coups tient en moins de 100 Ko d'analyse.
const maxGameAnalysisBody = 1 << 20

// Bien au-delà de ce qu'écrit Stockfish : une valeur hors de ces bornes n'est pas une analyse.
const (
	maxAnalysisCP   = 32000
	maxAnalysisMate = 500
)

var (
	uciMove        = regexp.MustCompile(`^[a-h][1-8][a-h][1-8][qrbn]?$`)
	analysisEngine = regexp.MustCompile(`^[A-Za-z0-9._/+=-]{1,40}$`)
)

type GameAnalysisStore interface {
	Analyses(ctx context.Context, userID string, keys []models.GameKey) ([]models.GameAnalysis, error)
	SaveAnalysis(ctx context.Context, userID string, analysis models.GameAnalysis) error
}

// GetGameAnalysesHandler rend les analyses gardées des parties demandées (GET /api/v2/analyses?keys=source:id,…).
func GetGameAnalysesHandler(store GameAnalysisStore) echo.HandlerFunc {
	return func(c *echo.Context) error {
		keys, parseErr := gameKeys(c.QueryParam("keys"))
		if parseErr != "" {
			return BadRequestResponse(c, parseErr)
		}
		userID, _ := c.Get("userID").(string)
		analyses, err := store.Analyses(c.Request().Context(), userID, keys)
		if err != nil {
			return InternalErrorResponse(c, "failed to load the analyses")
		}
		return c.JSON(http.StatusOK, map[string]any{"analyses": analyses})
	}
}

// PutGameAnalysisHandler garde l'analyse d'une partie du joueur (PUT /api/v2/analyses/:source/:id).
func PutGameAnalysisHandler(store GameAnalysisStore) echo.HandlerFunc {
	return func(c *echo.Context) error {
		keys, parseErr := gameKeys(c.Param("source") + ":" + c.Param("id"))
		if parseErr == "" && strings.Contains(c.Param("id"), ",") {
			parseErr = "one game at a time"
		}
		if parseErr != "" {
			return BadRequestResponse(c, parseErr)
		}
		body, err := io.ReadAll(io.LimitReader(c.Request().Body, maxGameAnalysisBody+1))
		if err != nil {
			return BadRequestResponse(c, "cannot read the analysis")
		}
		if len(body) > maxGameAnalysisBody {
			return ErrorResponse(c, http.StatusRequestEntityTooLarge, "analysis too large")
		}
		var analysis models.GameAnalysis
		if err := json.Unmarshal(body, &analysis); err != nil {
			return BadRequestResponse(c, "the analysis must be {engine, positions}")
		}
		if message := invalidAnalysis(analysis); message != "" {
			return BadRequestResponse(c, message)
		}
		analysis.Source, analysis.SourceID = keys[0].Source, keys[0].SourceID
		userID, _ := c.Get("userID").(string)
		switch err := store.SaveAnalysis(c.Request().Context(), userID, analysis); {
		case errors.Is(err, repository.ErrGameNotFound):
			return ErrorResponse(c, http.StatusNotFound, "no such game")
		case errors.Is(err, repository.ErrAnalysisDoesNotMatch):
			return BadRequestResponse(c, "one position per move, plus the last one")
		case err != nil:
			return InternalErrorResponse(c, "failed to save the analysis")
		}
		return c.NoContent(http.StatusNoContent)
	}
}

func invalidAnalysis(analysis models.GameAnalysis) string {
	if !analysisEngine.MatchString(analysis.Engine) {
		return "engine must name the engine and its setting"
	}
	if len(analysis.Positions) == 0 {
		return "one position per move, plus the last one"
	}
	for _, position := range analysis.Positions {
		if position.CP < -maxAnalysisCP || position.CP > maxAnalysisCP {
			return "cp out of range"
		}
		if position.Mate != nil && (*position.Mate < -maxAnalysisMate || *position.Mate > maxAnalysisMate) {
			return "mate out of range"
		}
		if position.Best != "" && !uciMove.MatchString(position.Best) {
			return "best must be a UCI move"
		}
	}
	return ""
}
