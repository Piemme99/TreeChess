package repository

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestFirstPlies_TheGamesListReadsOnlyTheStartOfAGameStoredInFull(t *testing.T) {
	plies := strings.Fields(strings.Repeat("Nf3 Nf6 Ng1 Ng8 ", 25))
	assert.Equal(t, strings.Join(plies[:80], " "), firstPlies(strings.Join(plies, " "), 80))
	assert.Equal(t, strings.Join(plies[:80], " "), firstPlies(strings.Join(plies[:80], " "), 80))
	assert.Equal(t, "e4 e5", firstPlies("e4 e5", 80))
}
