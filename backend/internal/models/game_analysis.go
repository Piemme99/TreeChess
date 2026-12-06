package models

import "time"

// AnalysedPosition est le verdict du moteur sur une position : centipions du point de vue des Blancs (un mat vaut
// ±3000), les coups avant le mat signés de même, le meilleur coup en UCI.
type AnalysedPosition struct {
	CP   int    `json:"cp"`
	Mate *int   `json:"mate,omitempty"`
	Best string `json:"best,omitempty"`
}

// GameAnalysis est l'analyse d'une partie par le moteur du navigateur : une position avant chaque coup, plus la
// dernière. Engine nomme le moteur et son réglage ; l'app ignore une analyse faite avec un autre.
type GameAnalysis struct {
	Source     string             `json:"source"`
	SourceID   string             `json:"id"`
	Engine     string             `json:"engine"`
	Positions  []AnalysedPosition `json:"positions"`
	AnalysedAt time.Time          `json:"analysedAt"`
}
