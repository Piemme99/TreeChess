package models

import "time"

// PlayedGame est une partie du joueur telle que la v2 la lit : sa couleur, ses coups en SAN, son résultat.
type PlayedGame struct {
	Source   string  `json:"source"`
	SourceID string  `json:"id"`
	Color    string  `json:"color"`
	Moves    string  `json:"moves"`
	Score    float64 `json:"score"`
	Rating   *int    `json:"rating,omitempty"`
	PlayedAt string  `json:"playedAt"`
}

// PlayedGameListPlies : la liste des parties ne rend que ce début, ce que lit l'arbre des ouvertures.
const PlayedGameListPlies = 80

// FullGame est une partie gardée jusqu'au bout, avec ce que lit le diagnostic. Les champs ajoutés sont nuls pour une
// partie importée avant qu'ils existent.
type FullGame struct {
	Source   string `json:"source"`
	SourceID string `json:"id"`
	Color    string `json:"color"`
	Moves    string `json:"moves"`
	// Clocks : centisecondes restant au joueur qui vient de jouer, une par demi-coup.
	Clocks         []int   `json:"clocks"`
	Initial        *int    `json:"initial"`
	Increment      *int    `json:"increment"`
	Speed          *string `json:"speed"`
	Termination    *string `json:"termination"`
	Score          float64 `json:"score"`
	Rating         *int    `json:"rating"`
	OpponentRating *int    `json:"opponentRating"`
	PlayedAt       string  `json:"playedAt"`
}

// SeriousGameMinInitial : une partie sérieuse se joue en 10 minutes ou plus, avec ou sans incrément.
const SeriousGameMinInitial = 600

// Comment une partie s'est finie, même vocabulaire pour Lichess et Chess.com.
const (
	TerminationCheckmate   = "checkmate"
	TerminationResignation = "resignation"
	TerminationTime        = "time"
	TerminationDraw        = "draw"
	TerminationAbandonment = "abandonment"
	TerminationOther       = "other"
)

// GameKey désigne une partie par sa source et son identifiant là-bas.
type GameKey struct {
	Source   string
	SourceID string
}

// PlayedGameImport est l'état du dernier import des parties d'un joueur.
type PlayedGameImport struct {
	Status     string     `json:"status"`
	Imported   int        `json:"imported"`
	Error      string     `json:"error,omitempty"`
	StartedAt  time.Time  `json:"startedAt"`
	FinishedAt *time.Time `json:"finishedAt,omitempty"`
	// FirstDoneAt est la fin du premier import réussi.
	FirstDoneAt *time.Time `json:"firstDoneAt,omitempty"`
	// Chesscom est le compte Chess.com dont les parties s'ajoutent à celles de Lichess, vide s'il n'y en a pas.
	Chesscom string `json:"chesscom,omitempty"`
}

const (
	PlayedGameImportNone    = "none"
	PlayedGameImportRunning = "running"
	PlayedGameImportDone    = "done"
	PlayedGameImportFailed  = "failed"
)
