package httpx

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"mime"
	"net/http"
)

// Error is an error with a status code and a message that is safe to show to the user.
type Error struct {
	Status  int
	Message string
}

func (e *Error) Error() string { return e.Message }

func NotFound() error             { return &Error{http.StatusNotFound, "Not found"} }
func Forbidden() error            { return &Error{http.StatusForbidden, "You do not have access"} }
func BadRequest(msg string) error { return &Error{http.StatusBadRequest, msg} }
func Unauthorized() error         { return &Error{http.StatusUnauthorized, "Log in to continue"} }
func Conflict(msg string) error   { return &Error{http.StatusConflict, msg} }

func StatusOf(err error) (int, string) {
	var e *Error
	if errors.As(err, &e) {
		return e.Status, e.Message
	}
	return http.StatusInternalServerError, "Something went wrong"
}

func WriteJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func WriteError(w http.ResponseWriter, r *http.Request, err error) {
	status, msg := StatusOf(err)
	if status >= 500 {
		slog.Error("request failed", "method", r.Method, "path", r.URL.Path, "err", err)
	}
	WriteJSON(w, status, map[string]string{"error": msg})
}

// DecodeJSON reads a JSON body. Requiring JSON blocks cross-site form posts, because browsers preflight it.
func DecodeJSON(r *http.Request, v any) error {
	// Parameters like "; charset=utf-8" are fine. Browsers preflight any application/json request.
	if mt, _, err := mime.ParseMediaType(r.Header.Get("Content-Type")); err != nil || mt != "application/json" {
		return BadRequest("Expected a JSON body")
	}
	r.Body = http.MaxBytesReader(nil, r.Body, 1<<20)
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		return BadRequest("Invalid JSON body")
	}
	return nil
}

// Viewer is the logged-in user of a request. A nil *Viewer means anonymous.
type Viewer struct {
	UserID      int64
	NamespaceID int64
	Username    string
	IsAdmin     bool
	Theme       string
}

type viewerKey struct{}

func WithViewer(ctx context.Context, v *Viewer) context.Context {
	return context.WithValue(ctx, viewerKey{}, v)
}

func ViewerFrom(ctx context.Context) *Viewer {
	v, _ := ctx.Value(viewerKey{}).(*Viewer)
	return v
}
