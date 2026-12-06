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

func TestPlayedGames_ChesscomAccount_AddsASecondSourceThatCanBeRemoved(t *testing.T) {
	testDB.TruncateAll(t)
	repos := testDB.Repos()
	ctx := context.Background()
	user := testhelpers.SeedUser(t, repos, "pia")
	chesscomGame := models.FullGame{Source: "chesscom", SourceID: "uuid-1", Color: "black", Moves: "e4 c5", Score: 0, PlayedAt: "2026-11-10"}

	added, err := repos.PlayedGame.SaveGames(ctx, user.ID, []models.FullGame{chesscomGame})
	require.NoError(t, err)
	assert.Zero(t, added, "no Chess.com game without a linked account")

	linked, err := repos.PlayedGame.LinkChesscom(ctx, user.ID, "Piemme78")
	require.NoError(t, err)
	assert.True(t, linked)
	added, err = repos.PlayedGame.SaveGames(ctx, user.ID, []models.FullGame{
		{Source: "lichess", SourceID: "abcd1234", Color: "white", Moves: "e4 e5", Score: 1, PlayedAt: "2026-11-01"},
		chesscomGame,
	})
	require.NoError(t, err)
	assert.Equal(t, 2, added)

	last, err := repos.PlayedGame.LastPlayedOn(ctx, user.ID, "lichess")
	require.NoError(t, err)
	assert.Equal(t, "2026-11-01", last, "a newer Chess.com game must not hide the Lichess games in between")

	linked, err = repos.PlayedGame.LinkChesscom(ctx, user.ID, "piemme78")
	require.NoError(t, err)
	assert.True(t, linked)
	linked, err = repos.PlayedGame.LinkChesscom(ctx, user.ID, "someoneelse")
	require.NoError(t, err)
	assert.False(t, linked)
	name, err := repos.PlayedGame.ChesscomUsername(ctx, user.ID)
	require.NoError(t, err)
	assert.Equal(t, "Piemme78", name)

	require.NoError(t, repos.PlayedGame.UnlinkChesscom(ctx, user.ID))
	games, err := repos.PlayedGame.ListGames(ctx, user.ID)
	require.NoError(t, err)
	require.Len(t, games, 1)
	assert.Equal(t, "lichess", games[0].Source)
	name, err = repos.PlayedGame.ChesscomUsername(ctx, user.ID)
	require.NoError(t, err)
	assert.Empty(t, name)
	added, err = repos.PlayedGame.SaveGames(ctx, user.ID, []models.FullGame{chesscomGame})
	require.NoError(t, err)
	assert.Zero(t, added, "an import still running must not bring back the games of a removed account")
}

func fullGame(id string, plies, initial, increment int, speed string) models.FullGame {
	cycle := []string{"Nf3", "Nf6", "Ng1", "Ng8"}
	moves := make([]string, plies)
	clocks := make([]int, plies)
	for i := range moves {
		moves[i] = cycle[i%4]
		clocks[i] = initial*100 - i*50
	}
	termination, rating, opponent := "resignation", 1650, 1702
	return models.FullGame{
		Source: "lichess", SourceID: id, Color: "white", Moves: strings.Join(moves, " "), Clocks: clocks,
		Initial: &initial, Increment: &increment, Speed: &speed, Termination: &termination,
		Score: 0, Rating: &rating, OpponentRating: &opponent, PlayedAt: "2026-11-10",
	}
}

func TestPlayedGames_GamesList_StaysTheFirst80PliesWithoutTheNewFields(t *testing.T) {
	testDB.TruncateAll(t)
	repos := testDB.Repos()
	server := testhelpers.SetupTestServer(t, repos)
	user := testhelpers.SeedUser(t, repos, "pia")
	_, err := repos.PlayedGame.SaveGames(context.Background(), user.ID, []models.FullGame{fullGame("long", 100, 600, 0, "rapid")})
	require.NoError(t, err)

	rec := server.DoRequest(testhelpers.AuthRequest(http.MethodGet, "/api/v2/games", nil, server.SignIn(t, user.ID).Token))
	require.Equal(t, http.StatusOK, rec.Code)
	var body struct {
		Games []map[string]any `json:"games"`
	}
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &body))
	require.Len(t, body.Games, 1)
	game := body.Games[0]
	assert.ElementsMatch(t, []string{"source", "id", "color", "moves", "score", "rating", "playedAt"}, keysOf(game))
	assert.Len(t, strings.Fields(game["moves"].(string)), 80)
}

func TestPlayedGames_FullGames_ReturnsWholeGamesByKeyOrTheSeriousOnesSinceADay(t *testing.T) {
	testDB.TruncateAll(t)
	repos := testDB.Repos()
	server := testhelpers.SetupTestServer(t, repos)
	ctx := context.Background()
	user := testhelpers.SeedUser(t, repos, "pia")
	other := testhelpers.SeedUser(t, repos, "someone")
	tenZero := fullGame("tenzero", 100, 600, 0, "rapid")
	fifteenTen := fullGame("fifteenten", 60, 900, 10, "rapid")
	threeTwo := fullGame("threetwo", 40, 180, 2, "blitz")
	old := fullGame("old", 40, 600, 0, "rapid")
	old.PlayedAt = "2026-10-01"
	cutBefore := models.FullGame{Source: "lichess", SourceID: "before", Color: "black", Moves: "e4 e5", Score: 1, PlayedAt: "2026-11-12"}
	_, err := repos.PlayedGame.SaveGames(ctx, user.ID, []models.FullGame{old, tenZero, threeTwo, fifteenTen, cutBefore})
	require.NoError(t, err)
	_, err = repos.PlayedGame.SaveGames(ctx, other.ID, []models.FullGame{fullGame("theirs", 40, 600, 0, "rapid")})
	require.NoError(t, err)
	token := server.SignIn(t, user.ID).Token

	read := func(query string) []models.FullGame {
		rec := server.DoRequest(testhelpers.AuthRequest(http.MethodGet, "/api/v2/games/full?"+query, nil, token))
		require.Equal(t, http.StatusOK, rec.Code, rec.Body.String())
		var body struct {
			Games []models.FullGame `json:"games"`
		}
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &body))
		return body.Games
	}

	byKey := read("keys=lichess:threetwo,lichess:tenzero,lichess:theirs,lichess:before")
	require.Len(t, byKey, 3, "another player's game is never returned")
	assert.Equal(t, []string{"tenzero", "threetwo", "before"}, idsOf(byKey), "ordered like the games list")
	assert.Equal(t, tenZero, byKey[0])
	assert.Len(t, byKey[0].Clocks, 100)
	assert.Nil(t, byKey[2].Clocks, "a game imported before the change has no clocks")

	serious := read("since=2026-11-01")
	assert.Equal(t, []string{"tenzero", "fifteenten"}, idsOf(serious), "10+0 and 15+10 are serious, 3+2 is not")

	for _, query := range []string{"", "since=2026-11-01&keys=lichess:a", "since=yesterday", "keys=lichess", "keys=chess24:a"} {
		rec := server.DoRequest(testhelpers.AuthRequest(http.MethodGet, "/api/v2/games/full?"+query, nil, token))
		assert.Equal(t, http.StatusBadRequest, rec.Code, query)
	}
}

func keysOf(object map[string]any) []string {
	keys := make([]string, 0, len(object))
	for key := range object {
		keys = append(keys, key)
	}
	return keys
}

func idsOf(games []models.FullGame) []string {
	ids := make([]string, len(games))
	for i, game := range games {
		ids[i] = game.SourceID
	}
	return ids
}

func TestPlayedGames_Refresh_CompletesKnownGamesWithoutMovingTheirRank(t *testing.T) {
	testDB.TruncateAll(t)
	repos := testDB.Repos()
	ctx := context.Background()
	user := testhelpers.SeedUser(t, repos, "pia")
	whole := fullGame("first", 100, 600, 0, "rapid")
	cut := models.FullGame{
		Source: "lichess", SourceID: "first", Color: "white", Score: 0, Rating: whole.Rating, PlayedAt: whole.PlayedAt,
		Moves: strings.Join(strings.Fields(whole.Moves)[:80], " "),
	}
	second := models.FullGame{Source: "lichess", SourceID: "second", Color: "black", Moves: "e4 e5", Score: 1, PlayedAt: whole.PlayedAt}
	added, err := repos.PlayedGame.SaveGames(ctx, user.ID, []models.FullGame{cut, second})
	require.NoError(t, err)
	require.Equal(t, 2, added)
	before, err := repos.PlayedGame.ListGames(ctx, user.ID)
	require.NoError(t, err)

	reread := whole
	reread.Color, reread.Score, reread.PlayedAt = "black", 1, "2026-11-30"
	added, err = repos.PlayedGame.SaveGames(ctx, user.ID, []models.FullGame{second, reread})
	require.NoError(t, err)
	assert.Zero(t, added, "a refreshed game is not a new one")

	after, err := repos.PlayedGame.ListGames(ctx, user.ID)
	require.NoError(t, err)
	assert.Equal(t, before, after, "the games list and its ranks do not move")
	games, err := repos.PlayedGame.FullGames(ctx, user.ID, []models.GameKey{{Source: "lichess", SourceID: "first"}})
	require.NoError(t, err)
	require.Len(t, games, 1)
	assert.Equal(t, whole, games[0], "moves and new fields completed; colour, score and day untouched")
}

func TestPlayedGames_FullGamesMark_IsSetOnlyByAnImportThatSucceeded(t *testing.T) {
	testDB.TruncateAll(t)
	repos := testDB.Repos()
	ctx := context.Background()
	user := testhelpers.SeedUser(t, repos, "pia")
	done := func() bool {
		marked, err := repos.PlayedGame.FullGamesDone(ctx, user.ID)
		require.NoError(t, err)
		return marked
	}
	assert.False(t, done())

	_, err := repos.PlayedGame.StartImport(ctx, user.ID)
	require.NoError(t, err)
	assert.False(t, done(), "an import still running (or killed midway) leaves the refresh to the next one")
	require.NoError(t, repos.PlayedGame.FinishImport(ctx, user.ID, 0, "Chess.com did not send all your games.", true))
	assert.False(t, done(), "a source that failed is read again in full next time")

	_, err = repos.PlayedGame.StartImport(ctx, user.ID)
	require.NoError(t, err)
	require.NoError(t, repos.PlayedGame.FinishImport(ctx, user.ID, 0, "", true))
	assert.True(t, done())

	_, err = repos.PlayedGame.StartImport(ctx, user.ID)
	require.NoError(t, err)
	assert.True(t, done(), "later imports read only new games")
}
