package webhooks

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Deliveries run in the background. The semaphore caps how many run at once, so a burst of pushes
// cannot open hundreds of connections.
var (
	sem     = make(chan struct{}, 8)
	pending sync.WaitGroup
	client  = &http.Client{
		Timeout: 10 * time.Second,
		// A redirect could point the request at an internal address. Receivers must use the final URL.
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
)

// Fire sends the event to every active hook of the repo that wants it. It does not wait for the deliveries.
func Fire(conn *sql.DB, repoID int64, event string, payload any) {
	hooks, err := listHooks(context.Background(), conn, repoID, event)
	if err != nil {
		slog.Error("list webhooks", "err", err)
		return
	}
	if len(hooks) == 0 {
		return
	}
	body, err := json.Marshal(payload)
	if err != nil {
		slog.Error("webhook payload", "err", err)
		return
	}
	for _, h := range hooks {
		pending.Add(1)
		go func() {
			defer pending.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			deliver(conn, h, event, body)
		}()
	}
}

// Ping sends a test event to one hook and waits for the result.
func Ping(ctx context.Context, conn *sql.DB, repoID, hookID int64, payload any) error {
	hooks, err := listHooks(ctx, conn, repoID, "ping")
	if err != nil {
		return err
	}
	body, _ := json.Marshal(payload)
	for _, h := range hooks {
		if h.ID == hookID {
			deliver(conn, h, "ping", body)
			return nil
		}
	}
	return nil
}

// Wait blocks until all started deliveries finish. Tests and shutdown use it.
func Wait() { pending.Wait() }

func sign(secret string, body []byte) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	return "sha256=" + hex.EncodeToString(mac.Sum(nil))
}

func deliver(conn *sql.DB, h Hook, event string, body []byte) {
	ctx := context.Background()
	res, err := conn.ExecContext(ctx, "INSERT INTO webhook_deliveries (webhook_id, event, created_at) VALUES (?, ?, ?)", h.ID, event, time.Now().Unix())
	if err != nil {
		slog.Error("record delivery", "err", err)
		return
	}
	deliveryID, _ := res.LastInsertId()

	start := time.Now()
	status, errMsg := post(h, event, deliveryID, body)
	conn.ExecContext(ctx, "UPDATE webhook_deliveries SET status = ?, error = ?, duration_ms = ? WHERE id = ?",
		status, errMsg, time.Since(start).Milliseconds(), deliveryID)
	// Only the last 50 deliveries per hook are kept.
	conn.ExecContext(ctx, `DELETE FROM webhook_deliveries WHERE webhook_id = ? AND id NOT IN
  (SELECT id FROM webhook_deliveries WHERE webhook_id = ? ORDER BY id DESC LIMIT 50)`, h.ID, h.ID)
}

// networkError gives a short reason for the delivery list. The full error goes to the log.
func networkError(err error) string {
	slog.Info("webhook delivery failed", "err", err)
	var netErr net.Error
	msg := err.Error()
	switch {
	case errors.As(err, &netErr) && netErr.Timeout():
		return "Timed out after 10 s"
	case strings.Contains(msg, "connection refused"):
		return "Connection refused"
	case strings.Contains(msg, "no such host"):
		return "Host not found"
	case strings.Contains(msg, "certificate"):
		return "TLS certificate not trusted"
	}
	return "Could not connect"
}

func post(h Hook, event string, deliveryID int64, body []byte) (int, string) {
	req, err := http.NewRequest(http.MethodPost, h.URL, bytes.NewReader(body))
	if err != nil {
		return 0, err.Error()
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", "PlainGit-Hookshot")
	req.Header.Set("X-PlainGit-Event", event)
	req.Header.Set("X-PlainGit-Delivery", fmt.Sprint(deliveryID))
	if h.secret != "" {
		sig := sign(h.secret, body)
		req.Header.Set("X-PlainGit-Signature-256", sig)
		// The GitHub header name lets existing receivers check the signature without changes.
		req.Header.Set("X-Hub-Signature-256", sig)
	}
	resp, err := client.Do(req)
	if err != nil {
		return 0, networkError(err)
	}
	defer resp.Body.Close()
	io.Copy(io.Discard, io.LimitReader(resp.Body, 64<<10))
	if resp.StatusCode >= 300 {
		return resp.StatusCode, resp.Status
	}
	return resp.StatusCode, ""
}
