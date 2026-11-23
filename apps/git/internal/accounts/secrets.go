package accounts

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base32"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"plaingit/internal/platform/httpx"
)

const SessionCookie = "plaingit_session"
const sessionTTL = 30 * 24 * time.Hour

// Access tokens start with this prefix, so secret scanners can find leaked ones.
const tokenPrefix = "pgt_"

func randomSecret() string {
	b := make([]byte, 20)
	rand.Read(b)
	return strings.ToLower(base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(b))
}

// Only hashes are stored. A database leak does not expose working sessions or tokens.
func hashSecret(s string) string {
	sum := sha256.Sum256([]byte(s))
	return hex.EncodeToString(sum[:])
}

func CreateSession(ctx context.Context, conn *sql.DB, userID int64) (string, time.Time, error) {
	token := randomSecret()
	expires := time.Now().Add(sessionTTL)
	_, err := conn.ExecContext(ctx, "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", hashSecret(token), userID, expires.Unix())
	return token, expires, err
}

func UserBySession(ctx context.Context, conn *sql.DB, token string) (*User, error) {
	var userID int64
	err := conn.QueryRowContext(ctx, "SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?", hashSecret(token), time.Now().Unix()).Scan(&userID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.Unauthorized()
	}
	if err != nil {
		return nil, err
	}
	return UserByID(ctx, conn, userID)
}

func DeleteSession(ctx context.Context, conn *sql.DB, token string) error {
	_, err := conn.ExecContext(ctx, "DELETE FROM sessions WHERE token_hash = ?", hashSecret(token))
	return err
}

type AccessToken struct {
	ID         int64  `json:"id"`
	Name       string `json:"name"`
	LastUsedAt *int64 `json:"lastUsedAt"`
	CreatedAt  int64  `json:"createdAt"`
}

// CreateToken returns the plain token. It is shown once and cannot be read again.
func CreateToken(ctx context.Context, conn *sql.DB, userID int64, name string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" || len(name) > 80 {
		return "", httpx.BadRequest("Give the token a name, up to 80 characters")
	}
	token := tokenPrefix + randomSecret()
	_, err := conn.ExecContext(ctx, "INSERT INTO access_tokens (user_id, name, token_hash, created_at) VALUES (?, ?, ?, ?)",
		userID, name, hashSecret(token), time.Now().Unix())
	return token, err
}

func ListTokens(ctx context.Context, conn *sql.DB, userID int64) ([]AccessToken, error) {
	rows, err := conn.QueryContext(ctx, "SELECT id, name, last_used_at, created_at FROM access_tokens WHERE user_id = ? ORDER BY created_at DESC", userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AccessToken{}
	for rows.Next() {
		var t AccessToken
		if err := rows.Scan(&t.ID, &t.Name, &t.LastUsedAt, &t.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func DeleteToken(ctx context.Context, conn *sql.DB, userID, tokenID int64) error {
	_, err := conn.ExecContext(ctx, "DELETE FROM access_tokens WHERE id = ? AND user_id = ?", tokenID, userID)
	return err
}

func UserByToken(ctx context.Context, conn *sql.DB, token string) (*User, error) {
	if !strings.HasPrefix(token, tokenPrefix) {
		return nil, httpx.Unauthorized()
	}
	var id, userID int64
	err := conn.QueryRowContext(ctx, "SELECT id, user_id FROM access_tokens WHERE token_hash = ?", hashSecret(token)).Scan(&id, &userID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.Unauthorized()
	}
	if err != nil {
		return nil, err
	}
	conn.ExecContext(ctx, "UPDATE access_tokens SET last_used_at = ? WHERE id = ?", time.Now().Unix(), id)
	return UserByID(ctx, conn, userID)
}

// UserByBasicAuth accepts an access token or the account password. Git clients send these over HTTPS.
func UserByBasicAuth(ctx context.Context, conn *sql.DB, username, secret string) (*User, error) {
	if strings.HasPrefix(secret, tokenPrefix) {
		return UserByToken(ctx, conn, secret)
	}
	return CheckPassword(ctx, conn, username, secret)
}

// NewSecret and HashSecret let other features make tokens that are stored the same way.
func NewSecret(prefix string) string { return prefix + randomSecret() }

func HashSecret(s string) string { return hashSecret(s) }
