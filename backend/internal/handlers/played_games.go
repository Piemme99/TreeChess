package handlers

import (
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/labstack/echo/v5"

	"github.com/kumquat/backend/internal/models"
	"github.com/kumquat/backend/internal/repository"
	"github.com/kumquat/backend/internal/services"
)

// PlayedGames regroupe l'import des parties Lichess et Chess.com de la v2 et leur lecture.
type PlayedGames struct {
	svc   *services.PlayedGameImportService
	users repository.UserRepository
}

func NewPlayedGames(svc *services.PlayedGameImportService, users repository.UserRepository) *PlayedGames {
	return &PlayedGames{svc: svc, users: users}
}

// StartImport lance l'import (POST /api/v2/games/import) et rend son état ; un import en cours n'est pas relancé.
func (h *PlayedGames) StartImport(c *echo.Context) error {
	userID, _ := c.Get("userID").(string)
	ctx := c.Request().Context()
	user, err := h.users.GetByID(ctx, userID)
	if err != nil {
		return InternalErrorResponse(c, "failed to load the account")
	}
	state, err := h.svc.Start(ctx, user)
	if errors.Is(err, services.ErrLichessNotLinked) {
		return c.JSON(http.StatusForbidden, map[string]string{
			"error": "Sign in with Lichess to import your games",
			"code":  "lichess_sign_in",
		})
	}
	if err != nil {
		return InternalErrorResponse(c, "failed to start the import")
	}
	return c.JSON(http.StatusAccepted, state)
}

// ImportStatus rend l'état du dernier import (GET /api/v2/games/import), « none » s'il n'y en a pas eu.
func (h *PlayedGames) ImportStatus(c *echo.Context) error {
	userID, _ := c.Get("userID").(string)
	state, err := h.svc.Status(c.Request().Context(), userID)
	if err != nil {
		return InternalErrorResponse(c, "failed to read the import")
	}
	return c.JSON(http.StatusOK, state)
}

// LinkChesscom ajoute un compte Chess.com (PUT /api/v2/games/chesscom) et lance l'import de ses parties.
func (h *PlayedGames) LinkChesscom(c *echo.Context) error {
	userID, _ := c.Get("userID").(string)
	ctx := c.Request().Context()
	var body struct {
		Username string `json:"username"`
	}
	if err := c.Bind(&body); err != nil {
		return BadRequestResponse(c, "invalid request body")
	}
	username := strings.TrimSpace(body.Username)
	user, err := h.users.GetByID(ctx, userID)
	if err != nil {
		return InternalErrorResponse(c, "failed to load the account")
	}
	state, err := h.svc.LinkChesscom(ctx, user, username)
	switch {
	case errors.Is(err, services.ErrChesscomPlayerNotFound):
		return c.JSON(http.StatusNotFound, map[string]string{"error": "No Chess.com player is called " + username})
	case errors.Is(err, services.ErrChesscomAlreadyLinked):
		return c.JSON(http.StatusConflict, map[string]string{"error": "Another Chess.com account is already linked"})
	case errors.Is(err, services.ErrChesscomUnreachable):
		return c.JSON(http.StatusBadGateway, map[string]string{"error": "Chess.com did not answer. Try again in a minute."})
	case errors.Is(err, services.ErrLichessNotLinked):
		return c.JSON(http.StatusForbidden, map[string]string{"error": "Sign in with Lichess to import your games", "code": "lichess_sign_in"})
	case err != nil:
		return InternalErrorResponse(c, "failed to link the Chess.com account")
	}
	return c.JSON(http.StatusAccepted, state)
}

// UnlinkChesscom oublie le compte Chess.com et ses parties (DELETE /api/v2/games/chesscom).
func (h *PlayedGames) UnlinkChesscom(c *echo.Context) error {
	userID, _ := c.Get("userID").(string)
	err := h.svc.UnlinkChesscom(c.Request().Context(), userID)
	if errors.Is(err, services.ErrImportRunning) {
		return c.JSON(http.StatusConflict, map[string]string{"error": "Your games are being imported. Try again when it is over."})
	}
	if err != nil {
		return InternalErrorResponse(c, "failed to remove the Chess.com account")
	}
	return c.NoContent(http.StatusNoContent)
}

// List rend les parties importées (GET /api/v2/games), de la plus ancienne à la plus récente.
func (h *PlayedGames) List(c *echo.Context) error {
	userID, _ := c.Get("userID").(string)
	games, err := h.svc.Games(c.Request().Context(), userID)
	if err != nil {
		return InternalErrorResponse(c, "failed to load your games")
	}
	return c.JSON(http.StatusOK, map[string]any{"games": games})
}

// fullGamesMaxKeys borne une demande par clés : le diagnostic lit au plus 200 parties.
const fullGamesMaxKeys = 200

// FullGames rend des parties entières (GET /api/v2/games/full) : celles de `keys` (source:id, séparées par des
// virgules), ou les parties sérieuses jouées depuis `since` (AAAA-MM-JJ).
func (h *PlayedGames) FullGames(c *echo.Context) error {
	userID, _ := c.Get("userID").(string)
	ctx := c.Request().Context()
	rawKeys, since := c.QueryParam("keys"), c.QueryParam("since")
	var games []models.FullGame
	var err error
	switch {
	case (rawKeys == "") == (since == ""):
		return BadRequestResponse(c, "give either keys or since")
	case since != "":
		// Postgres ne connaît pas l'an 0, que Go accepte.
		if day, parseErr := time.Parse(time.DateOnly, since); parseErr != nil || day.Year() < 1 {
			return BadRequestResponse(c, "since must be a day, YYYY-MM-DD")
		}
		games, err = h.svc.SeriousGamesSince(ctx, userID, since)
	default:
		keys, parseErr := gameKeys(rawKeys)
		if parseErr != "" {
			return BadRequestResponse(c, parseErr)
		}
		games, err = h.svc.FullGames(ctx, userID, keys)
	}
	if err != nil {
		return InternalErrorResponse(c, "failed to load your games")
	}
	return c.JSON(http.StatusOK, map[string]any{"games": games})
}

// gameKeys lit des clés `source:id` sans doublon ; un message d'erreur si l'une ne se lit pas.
func gameKeys(raw string) ([]models.GameKey, string) {
	parts := strings.Split(raw, ",")
	if len(parts) > fullGamesMaxKeys {
		return nil, fmt.Sprintf("at most %d keys", fullGamesMaxKeys)
	}
	seen := map[models.GameKey]bool{}
	keys := make([]models.GameKey, 0, len(parts))
	for _, part := range parts {
		source, id, ok := strings.Cut(part, ":")
		if !ok || (source != "lichess" && source != "chesscom") || id == "" || len(id) > 40 {
			return nil, "a key is source:id, with source lichess or chesscom"
		}
		key := models.GameKey{Source: source, SourceID: id}
		if !seen[key] {
			seen[key] = true
			keys = append(keys, key)
		}
	}
	return keys, ""
}
