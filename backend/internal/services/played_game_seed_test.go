package services

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kumquat/backend/internal/models"
)

func TestPlayedGameImportService_Seed_RefusesAGameWithAnIllegalMove(t *testing.T) {
	store := &fakePlayedGameStore{}
	svc := NewPlayedGameImportService(store, nil, nil)

	err := svc.Seed(context.Background(), "u1", []models.FullGame{
		{Color: "white", Moves: "e4 e5 Nf3", Score: 1, PlayedAt: "2026-11-01"},
		{Color: "black", Moves: "e4 e5 Ke3", Score: 0, PlayedAt: "2026-11-02"},
	}, time.Now())

	require.ErrorIs(t, err, ErrSeedGame)
	assert.Empty(t, store.saved, "no game is kept when one cannot be read")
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
