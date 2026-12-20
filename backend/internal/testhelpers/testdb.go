//go:build integration

package testhelpers

import (
	"context"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/testcontainers/testcontainers-go"
	"github.com/testcontainers/testcontainers-go/modules/postgres"
	"github.com/testcontainers/testcontainers-go/wait"

	"github.com/kumquat/backend/config"
	"github.com/kumquat/backend/internal/repository"
)

// Repos holds all real repository implementations for integration tests.
type Repos struct {
	User                 *repository.PostgresUserRepo
	RefreshToken         *repository.PostgresRefreshTokenRepo
	OpeningExplorerCache *repository.PostgresOpeningExplorerCacheRepo
	PlayedGame           *repository.PostgresPlayedGameRepo
	PlayerState          *repository.PostgresPlayerStateRepo
	GameAnalysis         *repository.PostgresGameAnalysisRepo
}

// TestDB wraps a PostgreSQL instance (a testcontainer, or the one at TEST_DATABASE_URL) with a connection pool and repos.
type TestDB struct {
	Container testcontainers.Container
	Pool      *pgxpool.Pool
	DB        *repository.DB
	repos     *Repos
}

// SetupTestDB launches a PostgreSQL container, runs migrations, and returns a TestDB.
// It uses t.Fatal on error, so it's suitable for use in individual test functions.
func SetupTestDB(t *testing.T) *TestDB {
	t.Helper()
	tdb, err := setupTestDB()
	if err != nil {
		t.Fatalf("SetupTestDB: %v", err)
	}
	return tdb
}

// MustSetupTestDB launches a PostgreSQL container for use in TestMain.
// It panics on error instead of using t.Fatal.
func MustSetupTestDB() *TestDB {
	tdb, err := setupTestDB()
	if err != nil {
		panic(fmt.Sprintf("MustSetupTestDB: %v", err))
	}
	return tdb
}

func setupTestDB() (*TestDB, error) {
	ctx := context.Background()

	// TEST_DATABASE_URL : une base Postgres déjà lancée, que les tests remplissent et vident, pour une machine sans
	// Docker (scripts/local-stack.sh integration).
	if url := os.Getenv("TEST_DATABASE_URL"); url != "" {
		// Les tests vident toutes les tables : jamais sur une base qui ne s'annonce pas comme de test.
		parsed, err := pgconn.ParseConfig(url)
		if err != nil {
			return nil, fmt.Errorf("TEST_DATABASE_URL: %w", err)
		}
		if !strings.HasSuffix(parsed.Database, "_test") {
			return nil, fmt.Errorf("TEST_DATABASE_URL must name a database ending in _test, got %q", parsed.Database)
		}
		db, err := repository.NewDB(config.Config{DatabaseURL: url})
		if err != nil {
			return nil, fmt.Errorf("initializing DB with migrations: %w", err)
		}
		return &TestDB{Pool: db.Pool, DB: db}, nil
	}

	pgContainer, err := postgres.Run(ctx,
		"postgres:17-alpine",
		postgres.WithDatabase("kumquat_test"),
		postgres.WithUsername("test"),
		postgres.WithPassword("test"),
		testcontainers.WithWaitStrategy(
			wait.ForLog("database system is ready to accept connections").
				WithOccurrence(2).
				WithStartupTimeout(30*time.Second),
		),
	)
	if err != nil {
		return nil, fmt.Errorf("starting postgres container: %w", err)
	}

	connStr, err := pgContainer.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		_ = pgContainer.Terminate(ctx)
		return nil, fmt.Errorf("getting connection string: %w", err)
	}

	cfg := config.Config{
		DatabaseURL: connStr,
	}

	db, err := repository.NewDB(cfg)
	if err != nil {
		_ = pgContainer.Terminate(ctx)
		return nil, fmt.Errorf("initializing DB with migrations: %w", err)
	}

	return &TestDB{
		Container: pgContainer,
		Pool:      db.Pool,
		DB:        db,
	}, nil
}

// Teardown closes the pool and terminates the container.
func (tdb *TestDB) Teardown() {
	if tdb.Pool != nil {
		tdb.Pool.Close()
	}
	if tdb.Container != nil {
		_ = tdb.Container.Terminate(context.Background())
	}
}

// TruncateAll removes all data from all tables, preserving schema.
func (tdb *TestDB) TruncateAll(t *testing.T) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := tdb.Pool.Exec(ctx,
		`TRUNCATE TABLE
			refresh_tokens, opening_explorer_cache,
			game_analyses, played_games, played_game_imports, chesscom_accounts, player_state, users
		CASCADE`)
	if err != nil {
		t.Fatalf("TruncateAll: %v", err)
	}
}

// Repos returns all real repositories wired to the test database pool.
func (tdb *TestDB) Repos() *Repos {
	if tdb.repos == nil {
		tdb.repos = &Repos{
			User:                 repository.NewPostgresUserRepo(tdb.Pool, testJWTSecret),
			RefreshToken:         repository.NewPostgresRefreshTokenRepo(tdb.Pool),
			OpeningExplorerCache: repository.NewPostgresOpeningExplorerCacheRepo(tdb.Pool),
			PlayedGame:           repository.NewPostgresPlayedGameRepo(tdb.Pool),
			PlayerState:          repository.NewPostgresPlayerStateRepo(tdb.Pool),
			GameAnalysis:         repository.NewPostgresGameAnalysisRepo(tdb.Pool),
		}
	}
	return tdb.repos
}
