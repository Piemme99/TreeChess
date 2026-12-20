//go:build integration

package integration

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kumquat/backend/internal/models"
	"github.com/kumquat/backend/internal/testhelpers"
)

func devLogin(ts *testhelpers.TestServer, body string) *httptest.ResponseRecorder {
	req := testhelpers.AuthRequest(http.MethodPost, "/api/auth/dev-login", []byte(body), "")
	req.RemoteAddr = "127.0.0.1:41000"
	req.Host = "localhost:8081"
	return ts.DoRequest(req)
}

func TestDevLogin_OpensASessionOnItsGames_AsAfterAnImport(t *testing.T) {
	testDB.TruncateAll(t)
	repos := testDB.Repos()
	ts := testhelpers.SetupTestServer(t, repos)

	rec := devLogin(ts, `{"importedOn": "2026-11-05", "games": [
		{"color": "white", "moves": "e4 e5 Nf3", "score": 1, "playedAt": "2026-11-01"},
		{"color": "black", "moves": "d4 d5", "score": 0.5, "playedAt": "2026-11-09", "id": "later"}
	]}`)
	require.Equal(t, http.StatusOK, rec.Code, rec.Body.String())
	var session models.AuthResponse
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &session))

	// Le navigateur, lui, n'a que le cookie : il l'échange comme au retour de Lichess.
	refresh := testhelpers.AuthRequest(http.MethodPost, "/api/auth/refresh", nil, "")
	refresh.AddCookie(testhelpers.RefreshCookie(rec))
	refreshed := ts.DoRequest(refresh)
	require.Equal(t, http.StatusOK, refreshed.Code, refreshed.Body.String())
	var browser struct {
		Token string `json:"token"`
		User  struct {
			LichessLinked   bool   `json:"lichessLinked"`
			LichessUsername string `json:"lichessUsername"`
		} `json:"user"`
	}
	require.NoError(t, json.Unmarshal(refreshed.Body.Bytes(), &browser))
	assert.True(t, browser.User.LichessLinked, "the app only reads the games of a Lichess account")
	assert.Equal(t, "dev", browser.User.LichessUsername)

	list := ts.DoRequest(testhelpers.AuthRequest(http.MethodGet, "/api/v2/games", nil, browser.Token))
	require.Equal(t, http.StatusOK, list.Code)
	var listed struct {
		Games []models.PlayedGame `json:"games"`
	}
	require.NoError(t, json.Unmarshal(list.Body.Bytes(), &listed))
	require.Len(t, listed.Games, 2)
	assert.Equal(t, "e4 e5 Nf3", listed.Games[0].Moves)
	assert.Equal(t, "later", listed.Games[1].SourceID)

	state, err := repos.PlayedGame.GetImport(context.Background(), session.User.ID)
	require.NoError(t, err)
	require.NotNil(t, state)
	assert.Equal(t, models.PlayedGameImportDone, state.Status)
	require.NotNil(t, state.FirstDoneAt)
	assert.Equal(t, "2026-11-05", state.FirstDoneAt.UTC().Format("2006-01-02"), "the repertoire is born on the import day")
}

func TestDevLogin_Reset_StartsTheAccountOver(t *testing.T) {
	testDB.TruncateAll(t)
	repos := testDB.Repos()
	ts := testhelpers.SetupTestServer(t, repos)
	ctx := context.Background()

	first := devLogin(ts, `{"games": [{"color": "white", "moves": "e4", "score": 1, "playedAt": "2026-11-01"}]}`)
	require.Equal(t, http.StatusOK, first.Code, first.Body.String())
	again := devLogin(ts, `{"reset": true}`)
	require.Equal(t, http.StatusOK, again.Code, again.Body.String())

	var session models.AuthResponse
	require.NoError(t, json.Unmarshal(again.Body.Bytes(), &session))
	games, err := repos.PlayedGame.ListGames(ctx, session.User.ID)
	require.NoError(t, err)
	assert.Empty(t, games)
	state, err := repos.PlayedGame.GetImport(ctx, session.User.ID)
	require.NoError(t, err)
	assert.Nil(t, state, "no import yet: the account lands on the import screen")
}
