package services

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/kumquat/backend/internal/models"
)

var (
	ErrChesscomPlayerNotFound = errors.New("chess.com player not found")
	ErrChesscomAlreadyLinked  = errors.New("another chess.com account is already linked")
	ErrChesscomUnreachable    = errors.New("chess.com did not answer")
	ErrImportRunning          = errors.New("an import is running")
)

// Les pseudos Chess.com : lettres, chiffres, tirets et soulignés, de 3 à 25 caractères.
var chesscomUsernamePattern = regexp.MustCompile(`^[A-Za-z0-9_-]{3,25}$`)

// Chess.com n'a pas de cadence classique, et le « daily » (un coup par jour) se joue livre ouvert.
var chesscomTimeClasses = map[string]bool{"blitz": true, "rapid": true}

var chesscomDraws = map[string]bool{
	"agreed": true, "repetition": true, "stalemate": true, "insufficient": true, "50move": true, "timevsinsufficient": true,
}

const standardStart = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"

// ChesscomGame est une partie d'une archive mensuelle de l'API publique de Chess.com.
type ChesscomGame struct {
	UUID         string         `json:"uuid"`
	PGN          string         `json:"pgn"`
	TimeControl  string         `json:"time_control"`
	TimeClass    string         `json:"time_class"`
	Rules        string         `json:"rules"`
	EndTime      int64          `json:"end_time"`
	InitialSetup string         `json:"initial_setup"`
	White        chesscomPlayer `json:"white"`
	Black        chesscomPlayer `json:"black"`
}

type chesscomPlayer struct {
	Username string `json:"username"`
	Rating   int    `json:"rating"`
	Result   string `json:"result"`
}

// PlayedGameFromChesscom garde une partie d'échecs standard en blitz ou en rapide jouée par `username`, entière et
// validée coup par coup ; false sinon.
func PlayedGameFromChesscom(game ChesscomGame, username string) (models.FullGame, bool) {
	if game.Rules != "chess" || !chesscomTimeClasses[game.TimeClass] || (game.InitialSetup != "" && game.InitialSetup != standardStart) {
		return models.FullGame{}, false
	}
	var color string
	var player, opponent chesscomPlayer
	switch {
	case strings.EqualFold(game.White.Username, username):
		color, player, opponent = "white", game.White, game.Black
	case strings.EqualFold(game.Black.Username, username):
		color, player, opponent = "black", game.Black, game.White
	default:
		return models.FullGame{}, false
	}
	score := 0.0
	if player.Result == "win" {
		score = 1
	} else if chesscomDraws[player.Result] {
		score = 0.5
	}
	full := models.FullGame{
		Source:      "chesscom",
		SourceID:    game.UUID,
		Color:       color,
		Score:       score,
		Speed:       &game.TimeClass,
		Termination: chesscomTermination(game.White.Result, game.Black.Result),
	}
	full.Initial, full.Increment = chesscomTimeControl(game.TimeControl)
	sans, clocks := movesOfPGN(game.PGN)
	return completeGame(full, sans, clocks, player.Rating, opponent.Rating, time.Unix(game.EndTime, 0))
}

// chesscomTimeControl lit « 600 » (10+0) ou « 900+10 » (15+10), en secondes ; nil pour une cadence par coup (« 1/86400 »).
func chesscomTimeControl(control string) (*int, *int) {
	base, extra, hasIncrement := strings.Cut(control, "+")
	initial, err := strconv.Atoi(base)
	if err != nil {
		return nil, nil
	}
	increment := 0
	if hasIncrement {
		if increment, err = strconv.Atoi(extra); err != nil {
			return nil, nil
		}
	}
	return &initial, &increment
}

// chesscomTermination se lit dans le résultat du perdant, ou de l'un des deux joueurs pour une nulle.
func chesscomTermination(white, black string) *string {
	result := white
	if white == "win" {
		result = black
	}
	termination := models.TerminationOther
	switch {
	case chesscomDraws[result]:
		termination = models.TerminationDraw
	case result == "checkmated":
		termination = models.TerminationCheckmate
	case result == "resigned":
		termination = models.TerminationResignation
	case result == "timeout":
		termination = models.TerminationTime
	case result == "abandoned":
		termination = models.TerminationAbandonment
	}
	return &termination
}

// movesOfPGN rend les coups en SAN du PGN d'une partie, sans en-têtes, lignes secondaires, numéros ni résultat, et la
// pendule après chaque coup lue dans ses commentaires `[%clk 0:09:58.5]`, en centisecondes ; nil si un coup n'a pas la
// sienne ; aucun coup pour un PGN dont les accolades ou les parenthèses ne se referment pas. Lu en une passe, sans
// expression régulière : l'import en lit plus de 6 000 d'affilée.
func movesOfPGN(pgn string) ([]string, []int) {
	var text strings.Builder
	for _, line := range strings.Split(pgn, "\n") {
		if !strings.HasPrefix(strings.TrimSpace(line), "[") {
			text.WriteString(line)
			text.WriteString(" ")
		}
	}
	body := text.String()
	var sans []string
	var clocks []int
	depth := 0
	for i := 0; i < len(body); {
		switch body[i] {
		case '{':
			end := strings.IndexByte(body[i:], '}')
			if end < 0 {
				return nil, nil
			}
			if depth == 0 && len(sans) > 0 && len(clocks) == len(sans)-1 {
				if clock, ok := clockOfComment(body[i+1 : i+end]); ok {
					clocks = append(clocks, clock)
				}
			}
			i += end + 1
		case '(':
			depth++
			i++
		case ')':
			if depth == 0 {
				return nil, nil
			}
			depth--
			i++
		case '}':
			return nil, nil
		case ' ', '\t', '\r':
			i++
		default:
			end := i
			for end < len(body) && !strings.ContainsRune(" \t\r{}()", rune(body[end])) {
				end++
			}
			if san := sanOfToken(body[i:end]); depth == 0 && san != "" {
				sans = append(sans, san)
			}
			i = end
		}
	}
	if depth > 0 {
		return nil, nil
	}
	if len(clocks) != len(sans) {
		clocks = nil
	}
	return sans, clocks
}

// sanOfToken retire le numéro d'un coup (« 12. », « 12... ») ; vide pour un résultat ou une annotation ($1).
func sanOfToken(token string) string {
	digits := 0
	for digits < len(token) && token[digits] >= '0' && token[digits] <= '9' {
		digits++
	}
	if digits > 0 && digits < len(token) && token[digits] == '.' {
		token = strings.TrimLeft(token[digits:], ".")
	}
	switch {
	case token == "", token == "1-0", token == "0-1", token == "1/2-1/2", token == "*", token[0] == '$':
		return ""
	}
	return token
}

// clockOfComment lit `[%clk 1:02:03.4]` (heures facultatives) en centisecondes.
func clockOfComment(comment string) (int, bool) {
	_, after, found := strings.Cut(comment, "[%clk ")
	if !found {
		return 0, false
	}
	value, _, found := strings.Cut(after, "]")
	if !found {
		return 0, false
	}
	parts := strings.Split(strings.TrimSpace(value), ":")
	if len(parts) < 2 || len(parts) > 3 {
		return 0, false
	}
	last := parts[len(parts)-1]
	// ParseFloat lirait aussi « NaN », « Inf » ou « 1e9 », qui déborderaient la colonne.
	if last == "" || strings.Trim(last, "0123456789.") != "" {
		return 0, false
	}
	seconds, err := strconv.ParseFloat(last, 64)
	if err != nil || seconds >= 60 {
		return 0, false
	}
	total := seconds
	for i, unit := range []float64{60, 3600}[:len(parts)-1] {
		n, err := strconv.Atoi(parts[len(parts)-2-i])
		if err != nil || n < 0 || n > 999 {
			return 0, false
		}
		total += float64(n) * unit
	}
	return int(math.Round(total * 100)), true
}

// ChesscomGames lit l'API publique de Chess.com : elle ne demande pas de compte, n'importe quel pseudo se lit.
type ChesscomGames interface {
	PlayerExists(ctx context.Context, username string) (bool, error)
	// StreamGames lit les parties des mois depuis celui de `since` (zéro pour toutes), du plus ancien au plus récent.
	StreamGames(ctx context.Context, username string, since time.Time, each func(ChesscomGame) error) error
}

// LinkChesscom ajoute les parties Chess.com du joueur aux siennes et lance leur import.
func (s *PlayedGameImportService) LinkChesscom(ctx context.Context, user *models.User, username string) (*models.PlayedGameImport, error) {
	if user.LichessUsername == nil || *user.LichessUsername == "" || user.LichessAccessToken == nil || *user.LichessAccessToken == "" {
		return nil, ErrLichessNotLinked
	}
	if !chesscomUsernamePattern.MatchString(username) {
		return nil, ErrChesscomPlayerNotFound
	}
	exists, err := s.chesscom.PlayerExists(ctx, username)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrChesscomUnreachable, err)
	}
	if !exists {
		return nil, ErrChesscomPlayerNotFound
	}
	linked, err := s.store.LinkChesscom(ctx, user.ID, username)
	if err != nil {
		return nil, err
	}
	if !linked {
		return nil, ErrChesscomAlreadyLinked
	}
	return s.Start(ctx, user)
}

// UnlinkChesscom oublie le compte Chess.com et ses parties ; pas pendant un import, qui les rajouterait.
func (s *PlayedGameImportService) UnlinkChesscom(ctx context.Context, userID string) error {
	state, err := s.store.GetImport(ctx, userID)
	if err != nil {
		return err
	}
	if state != nil && state.Status == models.PlayedGameImportRunning {
		return ErrImportRunning
	}
	return s.store.UnlinkChesscom(ctx, userID)
}

// ChesscomArchive lit les archives mensuelles d'un joueur sur l'API publique de Chess.com.
type ChesscomArchive struct {
	baseURL string
	client  *http.Client
}

func NewChesscomArchive(baseURL string, client *http.Client) *ChesscomArchive {
	return &ChesscomArchive{baseURL: strings.TrimRight(baseURL, "/"), client: client}
}

func (c *ChesscomArchive) get(ctx context.Context, path string, into any) (int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+path, nil)
	if err != nil {
		return 0, err
	}
	// Chess.com demande un User-Agent qui dise qui l'appelle.
	req.Header.Set("User-Agent", "Kumquat (https://kumquatchess.com)")
	req.Header.Set("Accept", "application/json")
	resp, err := c.client.Do(req)
	if err != nil {
		return 0, fmt.Errorf("chess.com %s: %w", path, err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return resp.StatusCode, nil
	}
	if err := json.NewDecoder(resp.Body).Decode(into); err != nil {
		return resp.StatusCode, fmt.Errorf("chess.com %s: %w", path, err)
	}
	return resp.StatusCode, nil
}

func (c *ChesscomArchive) PlayerExists(ctx context.Context, username string) (bool, error) {
	var profile struct{}
	status, err := c.get(ctx, "/player/"+url.PathEscape(strings.ToLower(username)), &profile)
	switch {
	case err != nil:
		return false, err
	case status == http.StatusOK:
		return true, nil
	case status == http.StatusNotFound || status == http.StatusGone:
		return false, nil
	default:
		return false, fmt.Errorf("chess.com profile: HTTP %d", status)
	}
}

func (c *ChesscomArchive) StreamGames(ctx context.Context, username string, since time.Time, each func(ChesscomGame) error) error {
	player := "/player/" + url.PathEscape(strings.ToLower(username))
	var list struct {
		Archives []string `json:"archives"`
	}
	if status, err := c.get(ctx, player+"/games/archives", &list); err != nil {
		return err
	} else if status != http.StatusOK {
		return fmt.Errorf("chess.com archives: HTTP %d", status)
	}
	from := ""
	if !since.IsZero() {
		from = since.UTC().Format("2006/01")
	}
	for _, archive := range list.Archives {
		// …/games/2026/09 : le mois se lit à la fin de l'adresse, qu'on reconstruit sur la base configurée.
		parts := strings.Split(strings.TrimRight(archive, "/"), "/")
		if len(parts) < 2 {
			continue
		}
		month := parts[len(parts)-2] + "/" + parts[len(parts)-1]
		if month < from {
			continue
		}
		var page struct {
			Games []ChesscomGame `json:"games"`
		}
		status, err := c.get(ctx, player+"/games/"+month, &page)
		if err != nil {
			return err
		}
		if status != http.StatusOK {
			return fmt.Errorf("chess.com archive %s: HTTP %d", month, status)
		}
		for _, game := range page.Games {
			if err := each(game); err != nil {
				return err
			}
		}
	}
	return nil
}
