package accounts

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"plaingit/internal/platform/httpx"

	gossh "golang.org/x/crypto/ssh"
)

type SSHKey struct {
	ID          int64  `json:"id"`
	Name        string `json:"name"`
	Fingerprint string `json:"fingerprint"`
	KeyType     string `json:"keyType"`
	LastUsedAt  *int64 `json:"lastUsedAt"`
	CreatedAt   int64  `json:"createdAt"`
}

func AddSSHKey(ctx context.Context, conn *sql.DB, userID int64, name, publicKey string) (*SSHKey, error) {
	key, comment, _, _, err := gossh.ParseAuthorizedKey([]byte(strings.TrimSpace(publicKey)))
	if err != nil {
		return nil, httpx.BadRequest("That is not a valid public key. Paste the contents of a .pub file")
	}
	name = strings.TrimSpace(name)
	if name == "" {
		name = comment
	}
	if name == "" {
		name = key.Type()
	}
	fp := gossh.FingerprintSHA256(key)
	authorized := strings.TrimSpace(string(gossh.MarshalAuthorizedKey(key)))
	now := time.Now().Unix()
	res, err := conn.ExecContext(ctx, "INSERT INTO ssh_keys (user_id, name, fingerprint, public_key, created_at) VALUES (?, ?, ?, ?, ?)",
		userID, name, fp, authorized, now)
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			return nil, httpx.Conflict("This key is already in use")
		}
		return nil, err
	}
	id, _ := res.LastInsertId()
	return &SSHKey{ID: id, Name: name, Fingerprint: fp, KeyType: key.Type(), CreatedAt: now}, nil
}

func ListSSHKeys(ctx context.Context, conn *sql.DB, userID int64) ([]SSHKey, error) {
	rows, err := conn.QueryContext(ctx, "SELECT id, name, fingerprint, public_key, last_used_at, created_at FROM ssh_keys WHERE user_id = ? ORDER BY created_at DESC", userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SSHKey{}
	for rows.Next() {
		var k SSHKey
		var pub string
		if err := rows.Scan(&k.ID, &k.Name, &k.Fingerprint, &pub, &k.LastUsedAt, &k.CreatedAt); err != nil {
			return nil, err
		}
		k.KeyType, _, _ = strings.Cut(pub, " ")
		out = append(out, k)
	}
	return out, rows.Err()
}

func DeleteSSHKey(ctx context.Context, conn *sql.DB, userID, keyID int64) error {
	_, err := conn.ExecContext(ctx, "DELETE FROM ssh_keys WHERE id = ? AND user_id = ?", keyID, userID)
	return err
}

func UserBySSHKey(ctx context.Context, conn *sql.DB, key gossh.PublicKey) (*User, error) {
	fp := gossh.FingerprintSHA256(key)
	var id, userID int64
	err := conn.QueryRowContext(ctx, "SELECT id, user_id FROM ssh_keys WHERE fingerprint = ?", fp).Scan(&id, &userID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, httpx.Unauthorized()
	}
	if err != nil {
		return nil, err
	}
	conn.ExecContext(ctx, "UPDATE ssh_keys SET last_used_at = ? WHERE id = ?", time.Now().Unix(), id)
	return UserByID(ctx, conn, userID)
}
