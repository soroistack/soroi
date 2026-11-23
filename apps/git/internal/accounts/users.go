package accounts

import (
	"context"
	"database/sql"
	"errors"
	"regexp"
	"strings"
	"sync"
	"time"

	"plaingit/internal/platform/httpx"

	"golang.org/x/crypto/bcrypt"
)

var slugPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,38}$`)

// These names collide with top-level routes.
var reservedSlugs = map[string]bool{
	"api": true, "assets": true, "login": true, "logout": true, "signup": true, "new": true,
	"settings": true, "admin": true, "explore": true, "download": true, "mcp": true, "health": true, "static": true, "favicon.ico": true,
}

func ValidSlug(slug string) bool {
	return slugPattern.MatchString(slug) && !reservedSlugs[slug]
}

type User struct {
	ID          int64  `json:"id"`
	NamespaceID int64  `json:"-"`
	Username    string `json:"username"`
	Email       string `json:"email"`
	IsAdmin     bool   `json:"isAdmin"`
	Theme       string `json:"theme"`
}

type SignupInput struct {
	Username string `json:"username"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

func CountUsers(ctx context.Context, conn *sql.DB) (int, error) {
	var n int
	err := conn.QueryRowContext(ctx, "SELECT COUNT(*) FROM users").Scan(&n)
	return n, err
}

// SignupAllowed is true for the first user of an instance, or when the instance has open signup.
func SignupAllowed(ctx context.Context, conn *sql.DB, openSignup bool) (bool, error) {
	if openSignup {
		return true, nil
	}
	n, err := CountUsers(ctx, conn)
	return n == 0, err
}

// CreateUser makes the user and their namespace. The first user of an instance becomes admin.
func CreateUser(ctx context.Context, conn *sql.DB, in SignupInput) (*User, error) {
	in.Username = strings.ToLower(strings.TrimSpace(in.Username))
	in.Email = strings.TrimSpace(in.Email)
	if !ValidSlug(in.Username) {
		return nil, httpx.BadRequest("Username can use a to z, 0 to 9 and dashes, up to 39 characters")
	}
	if !strings.Contains(in.Email, "@") {
		return nil, httpx.BadRequest("Enter a valid email")
	}
	if len(in.Password) < 8 {
		return nil, httpx.BadRequest("Password needs at least 8 characters")
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	return insertUser(ctx, conn, in.Username, in.Email, string(hash))
}

// noPassword is not a valid bcrypt hash, so no password matches it. OIDC accounts use it.
const noPassword = "!"

func insertUser(ctx context.Context, conn *sql.DB, username, email, hash string) (*User, error) {
	in := SignupInput{Username: username, Email: email}
	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	var existing int
	tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM namespaces WHERE slug = ?", in.Username).Scan(&existing)
	if existing > 0 {
		return nil, httpx.Conflict("That username is taken")
	}
	tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM users WHERE email = ?", in.Email).Scan(&existing)
	if existing > 0 {
		return nil, httpx.Conflict("That email already has an account")
	}
	var userCount int
	tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM users").Scan(&userCount)

	now := time.Now().Unix()
	res, err := tx.ExecContext(ctx, "INSERT INTO namespaces (slug, kind, display_name, created_at) VALUES (?, 'user', ?, ?)", in.Username, in.Username, now)
	if err != nil {
		return nil, err
	}
	nsID, _ := res.LastInsertId()
	res, err = tx.ExecContext(ctx, "INSERT INTO users (namespace_id, email, password_hash, is_admin, created_at) VALUES (?, ?, ?, ?, ?)",
		nsID, in.Email, hash, userCount == 0, now)
	if err != nil {
		return nil, err
	}
	userID, _ := res.LastInsertId()
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &User{ID: userID, NamespaceID: nsID, Username: in.Username, Email: in.Email, IsAdmin: userCount == 0, Theme: "system"}, nil
}

const userSelect = "SELECT u.id, u.namespace_id, n.slug, u.email, u.is_admin, u.theme, u.password_hash FROM users u JOIN namespaces n ON n.id = u.namespace_id "

func scanUser(row *sql.Row) (*User, string, error) {
	var u User
	var hash string
	err := row.Scan(&u.ID, &u.NamespaceID, &u.Username, &u.Email, &u.IsAdmin, &u.Theme, &hash)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, "", httpx.NotFound()
	}
	return &u, hash, err
}

func UserByID(ctx context.Context, conn *sql.DB, id int64) (*User, error) {
	u, _, err := scanUser(conn.QueryRowContext(ctx, userSelect+"WHERE u.id = ?", id))
	return u, err
}

func UserByUsername(ctx context.Context, conn *sql.DB, username string) (*User, error) {
	u, _, err := scanUser(conn.QueryRowContext(ctx, userSelect+"WHERE n.slug = ?", username))
	return u, err
}

// CheckPassword accepts a username or an email. It returns the same error for an unknown user and a wrong password.
func CheckPassword(ctx context.Context, conn *sql.DB, login, password string) (*User, error) {
	login = strings.TrimSpace(login)
	u, hash, err := scanUser(conn.QueryRowContext(ctx, userSelect+"WHERE n.slug = ? OR u.email = ?", login, login))
	invalid := &httpx.Error{Status: 401, Message: "Wrong username or password"}
	if err != nil {
		var he *httpx.Error
		if errors.As(err, &he) {
			bcrypt.CompareHashAndPassword(dummyHash(), []byte(password))
			return nil, invalid
		}
		return nil, err
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) != nil {
		return nil, invalid
	}
	return u, nil
}

// dummyHash keeps the response time equal for unknown users, so logins cannot probe usernames.
var dummyHash = sync.OnceValue(func() []byte {
	h, _ := bcrypt.GenerateFromPassword([]byte("dummy-password"), bcrypt.DefaultCost)
	return h
})

func ViewerOf(u *User) *httpx.Viewer {
	return &httpx.Viewer{UserID: u.ID, NamespaceID: u.NamespaceID, Username: u.Username, IsAdmin: u.IsAdmin, Theme: u.Theme}
}

func SetTheme(ctx context.Context, conn *sql.DB, userID int64, theme string) error {
	if theme != "system" && theme != "light" && theme != "dark" {
		return httpx.BadRequest("Theme must be system, light or dark")
	}
	_, err := conn.ExecContext(ctx, "UPDATE users SET theme = ? WHERE id = ?", theme, userID)
	return err
}
