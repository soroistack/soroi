"""Soroi Monitor error tracking for Python.

    import soroi_monitor
    soroi_monitor.init(dsn="https://<key>@<host>/<project>")
"""

from __future__ import annotations

import atexit
import json
import linecache
import os
import platform
import queue
import re
import socket
import sys
import sysconfig
import threading
import time
import traceback
import urllib.request
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Optional

__all__ = [
    "init",
    "capture_exception",
    "capture_message",
    "set_user",
    "set_tag",
    "add_breadcrumb",
    "flush",
    "is_enabled",
]

SDK = {"name": "soroi.python", "version": "0.1.0"}
SECRET_HEADERS = {"authorization", "cookie", "set-cookie", "x-api-key", "x-monitor-key", "proxy-authorization"}
MAX_EVENTS_PER_MINUTE = 30

# Library code lives here. Frames from these folders are not the app's own code.
_LIBRARY_PATHS = tuple(
    path for path in {sysconfig.get_paths().get("stdlib"), sysconfig.get_paths().get("purelib"), sysconfig.get_paths().get("platlib")} if path
)

_state: dict[str, Any] = {
    "enabled": False,
    "endpoint": "",
    "key": "",
    "options": {},
    "user": None,
    "tags": {},
    "breadcrumbs": [],
    "minute": 0.0,
    "sent": 0,
}
_queue: "queue.Queue[Optional[bytes]]" = queue.Queue(maxsize=100)
_worker: Optional[threading.Thread] = None


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def init(
    dsn: Optional[str] = None,
    *,
    release: Optional[str] = None,
    environment: Optional[str] = None,
    enabled: bool = True,
    before_send: Optional[Callable[[dict], Optional[dict]]] = None,
    handlers: bool = True,
) -> None:
    """Starts Soroi Monitor. Reads SOROI_MONITOR_DSN when no dsn is given."""
    global _worker
    dsn = (dsn or os.environ.get("SOROI_MONITOR_DSN") or "").strip()
    if not enabled or not dsn:
        return
    match = re.match(r"^(https?)://([^@/]+)@([^/]+)/([\w-]+)/?$", dsn)
    if not match:
        print(f'[soroi monitor] The DSN "{dsn}" is not valid. Copy it from the project\'s setup page.', file=sys.stderr)
        return
    scheme, key, host, project = match.groups()
    _state.update(
        enabled=True,
        key=key,
        endpoint=f"{scheme}://{host}/api/{project}/events",
        options={
            "release": release or os.environ.get("SOROI_MONITOR_RELEASE"),
            "environment": environment or os.environ.get("SOROI_MONITOR_ENVIRONMENT"),
            "before_send": before_send,
        },
    )
    if _worker is None:
        # Events are sent from a background thread, so a slow network never blocks a request.
        _worker = threading.Thread(target=_send_loop, name="soroi-monitor", daemon=True)
        _worker.start()
        atexit.register(flush)
    if handlers:
        _install_handlers()


def is_enabled() -> bool:
    return bool(_state["enabled"])


def set_user(user: Optional[dict]) -> None:
    _state["user"] = user


def set_tag(key: str, value: str) -> None:
    _state["tags"][key] = str(value)


def add_breadcrumb(category: str, message: str, level: str = "info") -> None:
    crumbs = _state["breadcrumbs"]
    crumbs.append({"timestamp": _now(), "category": category, "message": message[:1000], "level": level})
    del crumbs[:-50]


def _install_handlers() -> None:
    previous_hook = sys.excepthook

    def excepthook(kind, error, tb):
        if not issubclass(kind, KeyboardInterrupt):
            capture_exception(error, level="fatal")
            flush()
        previous_hook(kind, error, tb)

    sys.excepthook = excepthook

    previous_thread_hook = threading.excepthook

    def thread_hook(args):
        if args.exc_value is not None:
            capture_exception(args.exc_value)
        previous_thread_hook(args)

    threading.excepthook = thread_hook


def _in_app(path: str) -> bool:
    return not (path.startswith(_LIBRARY_PATHS) or path.startswith("<") or "site-packages" in path)


def _frames(error: BaseException) -> list[dict]:
    frames = []
    for summary in traceback.extract_tb(error.__traceback__):
        in_app = _in_app(summary.filename)
        frame = {
            "file": summary.filename,
            "function": summary.name,
            "line": summary.lineno,
            "inApp": in_app,
        }
        if in_app and summary.lineno:
            lines = linecache.getlines(summary.filename)
            index = summary.lineno - 1
            if 0 <= index < len(lines):
                clip = lambda text: text.rstrip("\n")[:300]
                frame["context"] = {
                    "pre": [clip(line) for line in lines[max(0, index - 5) : index]],
                    "line": clip(lines[index]),
                    "post": [clip(line) for line in lines[index + 1 : index + 6]],
                }
        frames.append(frame)
    # Python lists the oldest call first. Soroi Monitor wants the newest first.
    return list(reversed(frames))[:50]


def _clean_headers(headers: Optional[dict]) -> dict:
    return {str(k).lower(): str(v)[:500] for k, v in (headers or {}).items() if str(k).lower() not in SECRET_HEADERS}


def _rate_limited() -> bool:
    now = time.monotonic()
    if now - _state["minute"] > 60:
        _state["minute"] = now
        _state["sent"] = 0
    _state["sent"] += 1
    return _state["sent"] > MAX_EVENTS_PER_MINUTE


def _send(event: dict, request: Optional[dict], user: Optional[dict], tags: Optional[dict]) -> Optional[str]:
    if not _state["enabled"] or _rate_limited():
        return None
    event_id = uuid.uuid4().hex
    options = _state["options"]
    payload = {
        "id": event_id,
        "timestamp": _now(),
        "platform": "python",
        "sdk": SDK,
        "release": options.get("release"),
        "environment": options.get("environment"),
        "user": user or _state["user"],
        "tags": {
            "runtime": f"python {platform.python_version()}",
            "os": platform.system(),
            "server": socket.gethostname(),
            **_state["tags"],
            **(tags or {}),
        },
        "breadcrumbs": list(_state["breadcrumbs"]),
        **event,
    }
    if request:
        payload["request"] = {**request, "headers": _clean_headers(request.get("headers"))}
    payload = {key: value for key, value in payload.items() if value is not None}
    if options.get("before_send"):
        payload = options["before_send"](payload)
        if payload is None:
            return None
    try:
        _queue.put_nowait(json.dumps(payload, default=str).encode())
    except queue.Full:
        return None
    return event_id


def capture_exception(
    error: Optional[BaseException] = None,
    *,
    request: Optional[dict] = None,
    user: Optional[dict] = None,
    tags: Optional[dict] = None,
    level: str = "error",
) -> Optional[str]:
    """Sends an exception. Without an argument it sends the one being handled."""
    if error is None:
        error = sys.exc_info()[1]
    if error is None:
        return None
    # The same error often reaches two handlers, e.g. the framework and sys.excepthook.
    if getattr(error, "__soroi_sent__", False):
        return None
    try:
        error.__soroi_sent__ = True  # type: ignore[attr-defined]
    except AttributeError:
        pass
    return _send(
        {
            "level": level,
            "exception": {"type": type(error).__name__, "message": str(error), "frames": _frames(error)},
        },
        request,
        user,
        tags,
    )


def capture_message(message: str, level: str = "info", **context: Any) -> Optional[str]:
    return _send({"level": level, "message": message}, context.get("request"), context.get("user"), context.get("tags"))


def _post(body: bytes) -> None:
    request = urllib.request.Request(
        _state["endpoint"],
        data=body,
        headers={"Content-Type": "application/json", "X-Monitor-Key": _state["key"]},
        method="POST",
    )
    try:
        urllib.request.urlopen(request, timeout=3).close()
    except Exception as error:  # noqa: BLE001 - sending must never crash the app
        print(f"[soroi monitor] could not send an event: {error}", file=sys.stderr)


def _send_loop() -> None:
    while True:
        body = _queue.get()
        try:
            if body is not None:
                _post(body)
        finally:
            _queue.task_done()


def flush(timeout: float = 2.0) -> bool:
    """Waits until queued events are sent. Returns False on timeout."""
    deadline = time.monotonic() + timeout
    while _queue.unfinished_tasks and time.monotonic() < deadline:
        time.sleep(0.02)
    return not _queue.unfinished_tasks
