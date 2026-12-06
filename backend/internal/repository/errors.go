package repository

import "fmt"

// Sentinel errors for repository operations
var (
	// User errors
	ErrUserNotFound   = fmt.Errorf("user not found")
	ErrUsernameExists = fmt.Errorf("username already exists")

	// Refresh token errors
	ErrRefreshTokenNotFound = fmt.Errorf("refresh token not found")

	// Analyses des parties
	ErrGameNotFound         = fmt.Errorf("game not found")
	ErrAnalysisDoesNotMatch = fmt.Errorf("the analysis does not match the game's moves")
)
