package services

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kumquat/backend/internal/models"
)

func TestCheckSeedGames_RefusesAGameWithAnIllegalMove(t *testing.T) {
	err := CheckSeedGames([]models.FullGame{
		{Color: "white", Moves: "e4 e5 Nf3", Score: 1, PlayedAt: "2026-11-01"},
		{Color: "black", Moves: "e4 e5 Ke3", Score: 0, PlayedAt: "2026-11-02"},
	})

	require.ErrorIs(t, err, ErrSeedGame)
	assert.ErrorContains(t, err, "game 2")
}

func TestSkipLichessToken_ADevAccountAsksLichessNothing(t *testing.T) {
	asked := 0
	lichess := fakeStreamer{games: []LichessExportedGame{{ID: "abcd1234"}}}
	streamer := SkipLichessToken(lichess, "dev-login")
	count := func(LichessExportedGame) error { asked++; return nil }

	require.NoError(t, streamer.StreamGames(context.Background(), "DrNykterstein", "dev-login", 0, count))
	assert.Zero(t, asked, "the dev account's username may be a real player's")

	require.NoError(t, streamer.StreamGames(context.Background(), "DrNykterstein", "lip_real", 0, count))
	assert.Equal(t, 1, asked, "a player signed in with Lichess is still read")
}
