package services

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kumquat/backend/internal/models"
)

func lichessGame(speed, white, black, winner, moves string) LichessExportedGame {
	game := LichessExportedGame{ID: "g1", Variant: "standard", Speed: speed, Status: "mate", LastMoveAt: 1767225600000, Winner: winner, Moves: moves}
	game.Players.White.User.Name = white
	game.Players.White.Rating = 1810
	game.Players.Black.User.Name = black
	game.Players.Black.Rating = 1790
	return game
}

func TestPlayedGameFromLichess_KeepsBlitzRapidClassical_LeavesBulletOut(t *testing.T) {
	for _, speed := range []string{"blitz", "rapid", "classical"} {
		_, ok := PlayedGameFromLichess(lichessGame(speed, "Piemme78", "rival", "white", "e4 e5"), "piemme78")
		assert.True(t, ok, speed)
	}
	for _, speed := range []string{"bullet", "ultraBullet", "correspondence"} {
		_, ok := PlayedGameFromLichess(lichessGame(speed, "Piemme78", "rival", "white", "e4 e5"), "piemme78")
		assert.False(t, ok, speed)
	}
}

func TestPlayedGameFromLichess_ScoresFromThePlayersSide(t *testing.T) {
	won, _ := PlayedGameFromLichess(lichessGame("blitz", "rival", "Piemme78", "black", "e4 e5"), "Piemme78")
	assert.Equal(t, "black", won.Color)
	assert.Equal(t, 1.0, won.Score)
	assert.Equal(t, 1790, *won.Rating)

	lost, _ := PlayedGameFromLichess(lichessGame("blitz", "Piemme78", "rival", "black", "e4 e5"), "Piemme78")
	assert.Equal(t, "white", lost.Color)
	assert.Equal(t, 0.0, lost.Score)

	drawn, _ := PlayedGameFromLichess(lichessGame("blitz", "Piemme78", "rival", "", "e4 e5"), "Piemme78")
	assert.Equal(t, 0.5, drawn.Score)
	assert.Equal(t, "2026-01-01", drawn.PlayedAt)
}

func TestPlayedGameFromLichess_KeepsEveryPlyWithItsClock(t *testing.T) {
	// Les cavaliers vont et viennent : 100 demi-coups légaux.
	cycle := []string{"Nf3", "Nf6", "Ng1", "Ng8"}
	moves := make([]string, 0, 100)
	clocks := make([]int, 0, 100)
	for len(moves) < 100 {
		moves = append(moves, cycle[len(moves)%4])
		clocks = append(clocks, 60000-len(clocks)*100)
	}
	lichess := lichessGame("rapid", "Piemme78", "rival", "", strings.Join(moves, " "))
	lichess.Clocks = clocks
	game, ok := PlayedGameFromLichess(lichess, "Piemme78")
	require.True(t, ok)
	assert.Len(t, strings.Fields(game.Moves), 100)
	assert.Equal(t, clocks, game.Clocks)
}

func TestPlayedGameFromLichess_KeepsOneClockPerPlyAfterAResignation(t *testing.T) {
	// Lichess ajoute la pendule du joueur au trait quand la partie s'arrête sans coup final.
	lichess := lichessGame("rapid", "Piemme78", "rival", "white", "e4 e5 Nf3")
	lichess.Status = "resign"
	lichess.Clocks = []int{60000, 59800, 59500, 59000}
	game, ok := PlayedGameFromLichess(lichess, "Piemme78")
	require.True(t, ok)
	assert.Equal(t, []int{60000, 59800, 59500}, game.Clocks)
}

func TestPlayedGameFromLichess_DropsClocksThatDoNotMatchThePlies(t *testing.T) {
	lichess := lichessGame("rapid", "Piemme78", "rival", "white", "e4 e5 Nf3")
	lichess.Clocks = []int{60000, 60000}
	game, ok := PlayedGameFromLichess(lichess, "Piemme78")
	require.True(t, ok)
	assert.Nil(t, game.Clocks)
}

func TestPlayedGameFromLichess_KeepsTheTimeControlAndTheOpponentsRating(t *testing.T) {
	lichess := lichessGame("rapid", "rival", "Piemme78", "white", "e4 e5")
	lichess.Clock = &struct {
		Initial   int `json:"initial"`
		Increment int `json:"increment"`
	}{Initial: 900, Increment: 10}
	game, ok := PlayedGameFromLichess(lichess, "Piemme78")
	require.True(t, ok)
	assert.Equal(t, 900, *game.Initial)
	assert.Equal(t, 10, *game.Increment)
	assert.Equal(t, "rapid", *game.Speed)
	assert.Equal(t, 1790, *game.Rating)
	assert.Equal(t, 1810, *game.OpponentRating)
}

func TestPlayedGameFromLichess_SaysHowTheGameEnded(t *testing.T) {
	cases := []struct{ status, winner, termination string }{
		{"mate", "white", "checkmate"},
		{"resign", "black", "resignation"},
		{"outoftime", "black", "time"},
		{"outoftime", "", "draw"}, // le temps contre un matériel insuffisant pour mater
		{"timeout", "white", "abandonment"},
		{"stalemate", "", "draw"},
		{"draw", "", "draw"},
		{"cheat", "white", "other"},
	}
	for _, c := range cases {
		lichess := lichessGame("rapid", "Piemme78", "rival", c.winner, "e4 e5")
		lichess.Status = c.status
		game, ok := PlayedGameFromLichess(lichess, "Piemme78")
		require.True(t, ok, c.status)
		assert.Equal(t, c.termination, *game.Termination, c.status+" "+c.winner)
	}
}

func TestPlayedGameFromLichess_LeavesOutWhatIsNotAPlayedGame(t *testing.T) {
	illegal := lichessGame("blitz", "Piemme78", "rival", "white", "e4 e4")
	aborted := lichessGame("blitz", "Piemme78", "rival", "", "e4")
	aborted.Status = "aborted"
	variant := lichessGame("blitz", "Piemme78", "rival", "white", "e4 e5")
	variant.Variant = "chess960"
	someoneElse := lichessGame("blitz", "a", "b", "white", "e4 e5")
	for name, game := range map[string]LichessExportedGame{"illegal": illegal, "aborted": aborted, "variant": variant, "someone else": someoneElse} {
		_, ok := PlayedGameFromLichess(game, "Piemme78")
		assert.False(t, ok, name)
	}
}

type fakePlayedGameStore struct {
	mu       sync.Mutex
	last     map[string]string
	saved    []models.FullGame
	progress []int
	failure  *string
	running  bool
	chesscom string
	state    *models.PlayedGameImport
	born     bool
	// fullGames : un import a déjà lu les parties en entier.
	fullGames bool
}

func (f *fakePlayedGameStore) SaveGames(_ context.Context, _ string, games []models.FullGame) (int, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	added := 0
	for _, game := range games {
		known := false
		for _, saved := range f.saved {
			known = known || saved.SourceID == game.SourceID
		}
		if !known {
			f.saved = append(f.saved, game)
			added++
		}
	}
	return added, nil
}
func (f *fakePlayedGameStore) LastPlayedOn(_ context.Context, _, source string) (string, error) {
	return f.last[source], nil
}
func (f *fakePlayedGameStore) ListGames(context.Context, string) ([]models.PlayedGame, error) {
	return nil, nil
}
func (f *fakePlayedGameStore) FullGames(context.Context, string, []models.GameKey) ([]models.FullGame, error) {
	return f.saved, nil
}
func (f *fakePlayedGameStore) SeriousGamesSince(context.Context, string, string) ([]models.FullGame, error) {
	return f.saved, nil
}
func (f *fakePlayedGameStore) GetImport(context.Context, string) (*models.PlayedGameImport, error) {
	if f.state != nil {
		return f.state, nil
	}
	return &models.PlayedGameImport{Status: models.PlayedGameImportRunning}, nil
}
func (f *fakePlayedGameStore) StartImport(context.Context, string) (bool, error) {
	if f.running {
		return false, nil
	}
	f.running = true
	return true, nil
}
func (f *fakePlayedGameStore) UpdateProgress(_ context.Context, _ string, imported int) error {
	f.progress = append(f.progress, imported)
	return nil
}
func (f *fakePlayedGameStore) FinishImport(_ context.Context, _ string, _ int, failure string, born bool) error {
	f.failure = &failure
	f.born = born
	return nil
}
func (f *fakePlayedGameStore) SeedImport(context.Context, string, int, time.Time) error { return nil }
func (f *fakePlayedGameStore) FullGamesDone(context.Context, string) (bool, error) {
	return f.fullGames, nil
}
func (f *fakePlayedGameStore) ChesscomUsername(context.Context, string) (string, error) {
	return f.chesscom, nil
}
func (f *fakePlayedGameStore) LinkChesscom(_ context.Context, _, username string) (bool, error) {
	if f.chesscom == "" {
		f.chesscom = username
	}
	return strings.EqualFold(f.chesscom, username), nil
}
func (f *fakePlayedGameStore) UnlinkChesscom(context.Context, string) error {
	f.chesscom = ""
	return nil
}

type fakeStreamer struct {
	games []LichessExportedGame
	err   error
	since *int64
}

func (f fakeStreamer) StreamGames(_ context.Context, _, _ string, since int64, each func(LichessExportedGame) error) error {
	if f.since != nil {
		*f.since = since
	}
	for _, game := range f.games {
		if err := each(game); err != nil {
			return err
		}
	}
	return f.err
}

func TestPlayedGameImportService_Start_NeedsALinkedLichessAccount(t *testing.T) {
	svc := NewPlayedGameImportService(&fakePlayedGameStore{}, fakeStreamer{}, fakeChesscom{})
	_, err := svc.Start(context.Background(), &models.User{ID: "u1"})
	assert.ErrorIs(t, err, ErrLichessNotLinked)
}

func TestPlayedGameImportService_Run_SavesTheKeptGamesAndRecordsTheEnd(t *testing.T) {
	games := make([]LichessExportedGame, 0, 450)
	for i := 0; i < 450; i++ {
		speed := "blitz"
		if i%3 == 0 {
			speed = "bullet"
		}
		game := lichessGame(speed, "Piemme78", "rival", "white", "e4 e5")
		game.ID = strconv.Itoa(i)
		games = append(games, game)
	}
	store := &fakePlayedGameStore{}
	NewPlayedGameImportService(store, fakeStreamer{games: games}, fakeChesscom{}).run("u1", "Piemme78", "token")

	assert.Len(t, store.saved, 300)
	assert.Equal(t, []int{100, 200, 300}, store.progress)
	require.NotNil(t, store.failure)
	assert.Empty(t, *store.failure)
}

func TestPlayedGameImportService_Run_RecordsAFailedImport(t *testing.T) {
	store := &fakePlayedGameStore{}
	NewPlayedGameImportService(store, fakeStreamer{err: errors.New("HTTP 429")}, fakeChesscom{}).run("u1", "Piemme78", "token")
	require.NotNil(t, store.failure)
	assert.NotEmpty(t, *store.failure)
	assert.False(t, store.born)
}

func TestLichessGameExport_StreamGames_ReadsTheNDJSONExportWithTheToken(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "/games/user/Piemme78", r.URL.Path)
		assert.Equal(t, "Bearer secret", r.Header.Get("Authorization"))
		assert.Equal(t, "blitz,rapid,classical", r.URL.Query().Get("perfType"))
		assert.Equal(t, "dateAsc", r.URL.Query().Get("sort"), "an interrupted import must leave no gap before its newest game")
		assert.Equal(t, "true", r.URL.Query().Get("clocks"))
		_, _ = w.Write([]byte(`{"id":"a","variant":"standard","speed":"blitz","moves":"e4 e5"}` + "\n\n" + `{"id":"b","variant":"standard","speed":"rapid","moves":"d4"}` + "\n"))
	}))
	defer server.Close()

	var ids []string
	err := NewLichessGameExport(server.URL, server.Client()).StreamGames(context.Background(), "Piemme78", "secret", 0, func(game LichessExportedGame) error {
		ids = append(ids, game.ID)
		return nil
	})
	require.NoError(t, err)
	assert.Equal(t, []string{"a", "b"}, ids)
}

func TestPlayedGameImportService_Run_ReadsOnlyFromTheDayBeforeTheLastKnownLichessGame(t *testing.T) {
	var since int64 = -1
	// Une partie Chess.com plus récente ne fait pas sauter les parties Lichess d'entre-temps.
	store := &fakePlayedGameStore{last: map[string]string{"lichess": "2026-11-15", "chesscom": "2026-11-20"}, fullGames: true}
	NewPlayedGameImportService(store, fakeStreamer{since: &since}, fakeChesscom{}).run("u1", "Piemme78", "token")
	assert.Equal(t, int64(1794614400000), since) // 14 novembre 2026, 00:00 UTC
}

func TestPlayedGameImportService_Run_RereadsTheLast12MonthsOfGamesImportedBeforeTheyWereKeptInFull(t *testing.T) {
	var lichessSince int64
	var chesscomSince time.Time
	store := &fakePlayedGameStore{last: map[string]string{"lichess": "2026-11-15", "chesscom": "2026-11-20"}, chesscom: "Piemme78"}
	svc := NewPlayedGameImportService(store, fakeStreamer{since: &lichessSince}, fakeChesscom{since: &chesscomSince})
	svc.now = func() time.Time { return time.Date(2026, 12, 6, 9, 30, 0, 0, time.UTC) }
	svc.run("u1", "Piemme78", "token")
	refreshFrom := time.Date(2025, 12, 6, 9, 30, 0, 0, time.UTC)
	assert.Equal(t, refreshFrom.UnixMilli(), lichessSince)
	assert.Equal(t, refreshFrom, chesscomSince)
}

func TestPlayedGameImportService_Run_ReadsEverythingForANewPlayer(t *testing.T) {
	var since int64 = -1
	store := &fakePlayedGameStore{}
	NewPlayedGameImportService(store, fakeStreamer{since: &since}, fakeChesscom{}).run("u1", "Piemme78", "token")
	assert.Zero(t, since)
}

func TestPlayedGameImportService_Run_CountsOnlyTheGamesItDidNotHave(t *testing.T) {
	known := lichessGame("blitz", "Piemme78", "rival", "white", "e4 e5")
	known.ID = "known"
	fresh := known
	fresh.ID = "fresh"
	store := &fakePlayedGameStore{last: map[string]string{"lichess": "2026-11-15"}}
	_, _ = store.SaveGames(context.Background(), "u1", []models.FullGame{{SourceID: "known"}})
	NewPlayedGameImportService(store, fakeStreamer{games: []LichessExportedGame{known, fresh}}, fakeChesscom{}).run("u1", "Piemme78", "token")
	assert.Equal(t, []int{1}, store.progress)
}
