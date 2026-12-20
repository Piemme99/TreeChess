package handlers

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/labstack/echo/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kumquat/backend/internal/models"
	"github.com/kumquat/backend/internal/repository/mocks"
)

type devSessionsSpy struct{ opened int }

func (s *devSessionsSpy) FindOrCreateUser(context.Context, string, string, string) (*models.AuthResponse, bool, error) {
	s.opened++
	return &models.AuthResponse{Token: "access", RefreshToken: "refresh", User: models.User{ID: "u1"}}, true, nil
}

func devLoginFrom(remoteAddr, forwardedFor string, sessions DevSessions) *httptest.ResponseRecorder {
	return devLoginTo("localhost:8081", remoteAddr, forwardedFor, sessions)
}

func devLoginTo(host, remoteAddr, forwardedFor string, sessions DevSessions) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/api/auth/dev-login", strings.NewReader(`{}`))
	req.Header.Set("Content-Type", "application/json")
	req.Host = host
	req.RemoteAddr = remoteAddr
	if forwardedFor != "" {
		req.Header.Set("X-Forwarded-For", forwardedFor)
	}
	rec := httptest.NewRecorder()
	_ = DevLoginHandler(sessions, &mocks.MockUserRepo{}, nil, "dev-login")(echo.New().NewContext(req, rec))
	return rec
}

func TestDevLoginHandler_AnotherMachine_GetsNoSession(t *testing.T) {
	sessions := &devSessionsSpy{}

	// Un proxy devant le backend (nginx en production) : la connexion vient de son adresse, pas de la machine.
	rec := devLoginFrom("172.18.0.5:41000", "", sessions)

	assert.Equal(t, http.StatusForbidden, rec.Code)
	assert.Zero(t, sessions.opened)
	assert.Empty(t, rec.Result().Cookies())
}

func TestDevLoginHandler_AVisitorRelayedByTheDevServer_GetsNoSession(t *testing.T) {
	sessions := &devSessionsSpy{}

	// Vite écoute sur le réseau et relaie /api depuis la machine : son visiteur est dans X-Forwarded-For, après ce
	// qu'il a pu y écrire lui-même.
	rec := devLoginFrom("127.0.0.1:41000", "127.0.0.1, 192.168.1.20", sessions)

	assert.Equal(t, http.StatusForbidden, rec.Code)
	assert.Zero(t, sessions.opened)
}

func TestDevLoginHandler_APageUnderANameThatPointsAtThisMachine_GetsNoSession(t *testing.T) {
	sessions := &devSessionsSpy{}

	// Un site dont le nom se résout vers 127.0.0.1 : le navigateur de la machine s'y connecte bien depuis elle.
	rec := devLoginTo("rebound.example:8081", "127.0.0.1:41000", "", sessions)

	assert.Equal(t, http.StatusForbidden, rec.Code)
	assert.Zero(t, sessions.opened)
}

func TestDevLoginHandler_ThisMachine_GetsTheRefreshCookieAndNoRefreshTokenInTheBody(t *testing.T) {
	sessions := &devSessionsSpy{}

	// Le navigateur de la machine, relayé par Vite.
	rec := devLoginFrom("127.0.0.1:41000", "::1", sessions)

	require.Equal(t, http.StatusOK, rec.Code)
	cookies := rec.Result().Cookies()
	require.Len(t, cookies, 1)
	assert.Equal(t, refreshTokenCookieName, cookies[0].Name)
	assert.Equal(t, "refresh", cookies[0].Value)
	assert.NotContains(t, rec.Body.String(), "refresh")
}
