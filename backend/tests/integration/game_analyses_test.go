//go:build integration

package integration

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kumquat/backend/internal/models"
	"github.com/kumquat/backend/internal/testhelpers"
)

func analysisBody(positions int) string {
	entries := make([]string, positions)
	for i := range entries {
		entries[i] = `{"cp":15,"best":"g1f3"}`
	}
	return `{"engine":"sf18-lite/n120k","positions":[` + strings.Join(entries, ",") + `]}`
}

func TestGameAnalyses_AnalysisWrittenOnceIsReadBackOnlyByItsPlayer(t *testing.T) {
	testDB.TruncateAll(t)
	repos := testDB.Repos()
	server := testhelpers.SetupTestServer(t, repos)
	ctx := context.Background()
	user := testhelpers.SeedUser(t, repos, "pia")
	other := testhelpers.SeedUser(t, repos, "someone")
	_, err := repos.PlayedGame.SaveGames(ctx, user.ID, []models.FullGame{fullGame("mine", 40, 600, 0, "rapid"), fullGame("bare", 10, 600, 0, "rapid")})
	require.NoError(t, err)
	_, err = repos.PlayedGame.SaveGames(ctx, other.ID, []models.FullGame{fullGame("theirs", 40, 600, 0, "rapid")})
	require.NoError(t, err)
	token := server.SignIn(t, user.ID).Token
	put := func(path, body, token string) int {
		return server.DoRequest(testhelpers.AuthRequest(http.MethodPut, "/api/v2/analyses/"+path, []byte(body), token)).Code
	}

	assert.Equal(t, http.StatusNoContent, put("lichess/mine", analysisBody(41), token))
	assert.Equal(t, http.StatusNoContent, put("lichess/mine", analysisBody(41), token), "writing it again replaces it")
	assert.Equal(t, http.StatusBadRequest, put("lichess/bare", analysisBody(41), token), "one position per move, plus the last one")
	assert.Equal(t, http.StatusNotFound, put("lichess/theirs", analysisBody(41), token), "another player's game")
	assert.Equal(t, http.StatusNotFound, put("lichess/nothing", analysisBody(41), token))

	read := func(token string) []models.GameAnalysis {
		rec := server.DoRequest(testhelpers.AuthRequest(http.MethodGet, "/api/v2/analyses?keys=lichess:mine,lichess:bare,lichess:theirs", nil, token))
		require.Equal(t, http.StatusOK, rec.Code, rec.Body.String())
		var body struct {
			Analyses []models.GameAnalysis `json:"analyses"`
		}
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &body))
		return body.Analyses
	}
	mine := read(token)
	require.Len(t, mine, 1)
	assert.Equal(t, "mine", mine[0].SourceID)
	assert.Equal(t, "sf18-lite/n120k", mine[0].Engine)
	require.Len(t, mine[0].Positions, 41)
	assert.Equal(t, models.AnalysedPosition{CP: 15, Best: "g1f3"}, mine[0].Positions[0])
	assert.Empty(t, read(server.SignIn(t, other.ID).Token), "never read by another player")
}

func TestGameAnalyses_LeaveWithTheirGame(t *testing.T) {
	testDB.TruncateAll(t)
	repos := testDB.Repos()
	ctx := context.Background()
	user := testhelpers.SeedUser(t, repos, "pia")
	_, err := repos.PlayedGame.LinkChesscom(ctx, user.ID, "Piemme78")
	require.NoError(t, err)
	chesscom := fullGame("uuid-1", 2, 600, 0, "rapid")
	chesscom.Source = "chesscom"
	_, err = repos.PlayedGame.SaveGames(ctx, user.ID, []models.FullGame{fullGame("mine", 2, 600, 0, "rapid"), chesscom})
	require.NoError(t, err)
	positions := []models.AnalysedPosition{{CP: 10}, {CP: 20}, {CP: 30}}
	for _, key := range []models.GameKey{{Source: "lichess", SourceID: "mine"}, {Source: "chesscom", SourceID: "uuid-1"}} {
		require.NoError(t, repos.GameAnalysis.SaveAnalysis(ctx, user.ID, models.GameAnalysis{Source: key.Source, SourceID: key.SourceID, Engine: "sf", Positions: positions}))
	}
	keys := []models.GameKey{{Source: "lichess", SourceID: "mine"}, {Source: "chesscom", SourceID: "uuid-1"}}

	require.NoError(t, repos.PlayedGame.UnlinkChesscom(ctx, user.ID))
	left, err := repos.GameAnalysis.Analyses(ctx, user.ID, keys)
	require.NoError(t, err)
	require.Len(t, left, 1, "removing Chess.com removes the analyses of its games")
	assert.Equal(t, "lichess", left[0].Source)

	require.NoError(t, repos.User.Delete(ctx, user.ID))
	left, err = repos.GameAnalysis.Analyses(ctx, user.ID, keys)
	require.NoError(t, err)
	assert.Empty(t, left, "deleting the account removes its analyses")
}
