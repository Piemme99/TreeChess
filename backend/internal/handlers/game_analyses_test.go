package handlers

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/labstack/echo/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kumquat/backend/internal/models"
	"github.com/kumquat/backend/internal/repository"
)

type stubGameAnalyses struct {
	saved []models.GameAnalysis
	err   error
}

func (s *stubGameAnalyses) Analyses(context.Context, string, []models.GameKey) ([]models.GameAnalysis, error) {
	return s.saved, nil
}

func (s *stubGameAnalyses) SaveAnalysis(_ context.Context, _ string, analysis models.GameAnalysis) error {
	if s.err != nil {
		return s.err
	}
	s.saved = append(s.saved, analysis)
	return nil
}

func putAnalysis(t *testing.T, store GameAnalysisStore, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	e := echo.New()
	e.PUT("/api/v2/analyses/:source/:id", signedIn(PutGameAnalysisHandler(store)))
	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, path, strings.NewReader(body)))
	return rec
}

func TestPutGameAnalysisHandler_SavesTheAnalysisOfTheGameInThePath(t *testing.T) {
	store := &stubGameAnalyses{}
	rec := putAnalysis(t, store, "/api/v2/analyses/lichess/abcd1234",
		`{"engine":"sf18-lite/n120k","positions":[{"cp":20,"best":"e2e4"},{"cp":3000,"mate":2,"best":"e7e8q"},{"cp":-3000,"mate":0}]}`)
	require.Equal(t, http.StatusNoContent, rec.Code, rec.Body.String())
	require.Len(t, store.saved, 1)
	saved := store.saved[0]
	assert.Equal(t, "lichess", saved.Source)
	assert.Equal(t, "abcd1234", saved.SourceID)
	assert.Equal(t, "sf18-lite/n120k", saved.Engine)
	require.Len(t, saved.Positions, 3)
	assert.Equal(t, 2, *saved.Positions[1].Mate)
	assert.Equal(t, 0, *saved.Positions[2].Mate, "a mated position keeps its mate in 0")
}

func TestPutGameAnalysisHandler_RefusesWhatIsNotAnAnalysis(t *testing.T) {
	store := &stubGameAnalyses{}
	for name, body := range map[string]string{
		"no engine":       `{"positions":[{"cp":0}]}`,
		"no position":     `{"engine":"sf","positions":[]}`,
		"cp out of range": `{"engine":"sf","positions":[{"cp":99999}]}`,
		"mate too far":    `{"engine":"sf","positions":[{"cp":3000,"mate":9999}]}`,
		"best not UCI":    `{"engine":"sf","positions":[{"cp":0,"best":"Nf3"}]}`,
		"not JSON":        `{"engine":`,
	} {
		assert.Equal(t, http.StatusBadRequest, putAnalysis(t, store, "/api/v2/analyses/lichess/abcd1234", body).Code, name)
	}
	assert.Equal(t, http.StatusBadRequest, putAnalysis(t, store, "/api/v2/analyses/chess24/abcd1234", `{"engine":"sf","positions":[{"cp":0}]}`).Code)
	assert.Equal(t, http.StatusBadRequest, putAnalysis(t, store, "/api/v2/analyses/lichess/abc,lichess:def", `{"engine":"sf","positions":[{"cp":0}]}`).Code)
	assert.Empty(t, store.saved)
}

func TestPutGameAnalysisHandler_SaysWhenTheGameIsNotThePlayersOrTheMovesDoNotMatch(t *testing.T) {
	body := `{"engine":"sf","positions":[{"cp":0}]}`
	assert.Equal(t, http.StatusNotFound, putAnalysis(t, &stubGameAnalyses{err: repository.ErrGameNotFound}, "/api/v2/analyses/lichess/a", body).Code)
	assert.Equal(t, http.StatusBadRequest, putAnalysis(t, &stubGameAnalyses{err: repository.ErrAnalysisDoesNotMatch}, "/api/v2/analyses/lichess/a", body).Code)
}
