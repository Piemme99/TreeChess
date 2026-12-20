package handlers

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/labstack/echo/v5"

	"github.com/kumquat/backend/internal/models"
	"github.com/kumquat/backend/internal/repository"
	"github.com/kumquat/backend/internal/services"
)

// DevLoginRequest : le compte de dev à ouvrir et, s'il y en a, les parties dont naît son répertoire.
type DevLoginRequest struct {
	// Username : « dev » par défaut. Deux pseudos sont deux comptes.
	Username string `json:"username"`
	// Reset : le compte repart de zéro (parties, décisions, analyses).
	Reset bool `json:"reset"`
	// ImportedOn : le jour de l'import (AAAA-MM-JJ), aujourd'hui par défaut ; les parties d'après sont à vérifier.
	ImportedOn string `json:"importedOn"`
	// Games : sans elles et sans ImportedOn, le compte arrive sur l'écran d'import, comme après une première connexion.
	Games []models.FullGame `json:"games"`
}

// DevSessions ouvre une session comme le fait le retour de Lichess.
type DevSessions interface {
	FindOrCreateUser(ctx context.Context, provider, oauthID, username string) (*models.AuthResponse, bool, error)
}

// DevGameSeeder donne à un compte de dev ses parties, déjà validées (services.CheckSeedGames).
type DevGameSeeder interface {
	Seed(ctx context.Context, userID string, games []models.FullGame, importedOn time.Time) error
}

// fromThisMachine : la connexion vient de la machine, et personne d'autre n'est derrière. L'adresse de la connexion,
// pas RealIP, qui fait confiance aux proxys privés ; et le serveur de dev de Vite, joignable du réseau, relaie /api
// depuis la machine en nommant son visiteur dans X-Forwarded-For. Host et Origin doivent nommer la machine aussi :
// une page d'un autre site ouverte dans son navigateur ne passe pas par un nom de domaine qui pointe sur elle.
// Limite : un relais TCP (ssh -R, socat) présente ses visiteurs comme la machine, sans rien dire d'eux.
func fromThisMachine(r *http.Request) bool {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if ip := net.ParseIP(host); err != nil || ip == nil || !ip.IsLoopback() {
		return false
	}
	for _, forwarded := range r.Header.Values("X-Forwarded-For") {
		for hop := range strings.SplitSeq(forwarded, ",") {
			if ip := net.ParseIP(strings.TrimSpace(hop)); ip == nil || !ip.IsLoopback() {
				return false
			}
		}
	}
	if !namesThisMachine(r.Host) {
		return false
	}
	if origin := r.Header.Get("Origin"); origin != "" {
		parsed, err := url.Parse(origin)
		if err != nil || !namesThisMachine(parsed.Host) {
			return false
		}
	}
	return true
}

// namesThisMachine dit si `hostport` (« localhost:5174 », « [::1]:8081 ») est localhost ou une adresse de bouclage.
func namesThisMachine(hostport string) bool {
	host := hostport
	if name, _, err := net.SplitHostPort(hostport); err == nil {
		host = name
	}
	host = strings.Trim(host, "[]")
	if host == "localhost" {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

var devUsername = regexp.MustCompile(`^[A-Za-z0-9_-]{2,30}$`)

// DevLoginHandler connecte un compte de dev sans passer par Lichess (POST /api/auth/dev-login) : la route n'existe
// qu'avec DEV_LOGIN, que la configuration refuse en production, et ne répond qu'à la machine elle-même. `lichessToken`
// tient lieu de jeton Lichess au compte : un vrai jeton fait répondre l'explorateur.
func DevLoginHandler(sessions DevSessions, users repository.UserRepository, games DevGameSeeder, lichessToken string) echo.HandlerFunc {
	return func(c *echo.Context) error {
		if !fromThisMachine(c.Request()) {
			return ErrorResponse(c, http.StatusForbidden, "the dev sign-in only answers this machine")
		}

		var req DevLoginRequest
		var err error
		if err = c.Bind(&req); err != nil {
			return BadRequestResponse(c, "invalid request body")
		}
		if req.Username == "" {
			req.Username = "dev"
		}
		if !devUsername.MatchString(req.Username) {
			return BadRequestResponse(c, "username must be 2 to 30 letters, digits, _ or -")
		}
		importedOn := time.Now().UTC()
		if req.ImportedOn != "" {
			// Postgres ne connaît pas l'an 0, que Go accepte.
			if importedOn, err = time.Parse(time.DateOnly, req.ImportedOn); err != nil || importedOn.Year() < 1 {
				return BadRequestResponse(c, "importedOn must be a day, YYYY-MM-DD")
			}
			// Midi UTC : l'app lit le jour dans l'heure que rend le serveur, quel que soit son fuseau.
			importedOn = importedOn.Add(12 * time.Hour)
		}
		// Avant de toucher au compte : une partie illisible ne coûte pas ses parties à un compte remis à zéro.
		if err := services.CheckSeedGames(req.Games); err != nil {
			return BadRequestResponse(c, err.Error())
		}

		ctx := c.Request().Context()
		// Aucun identifiant Lichess ne contient « : » : un compte de dev ne prend jamais la place d'un vrai.
		oauthID := "dev:" + req.Username
		if req.Reset {
			user, err := users.FindByOAuth(ctx, "lichess", oauthID)
			if err == nil && user != nil {
				err = users.Delete(ctx, user.ID)
			}
			if err != nil && !errors.Is(err, repository.ErrUserNotFound) {
				return InternalErrorResponse(c, "failed to reset the dev account")
			}
		}
		resp, _, err := sessions.FindOrCreateUser(ctx, "lichess", oauthID, req.Username)
		if err != nil || resp.RefreshToken == "" {
			return InternalErrorResponse(c, "failed to open the dev account")
		}
		if err := users.UpdateLichessToken(ctx, resp.User.ID, lichessToken); err != nil {
			return InternalErrorResponse(c, "failed to link the dev account")
		}
		resp.User.LichessAccessToken = &lichessToken

		if len(req.Games) > 0 || req.ImportedOn != "" {
			if err := games.Seed(ctx, resp.User.ID, req.Games, importedOn); err != nil {
				return InternalErrorResponse(c, "failed to seed the games")
			}
		}

		setRefreshTokenCookie(c, resp.RefreshToken, false)
		resp.RefreshToken = ""
		return c.JSON(http.StatusOK, resp)
	}
}
