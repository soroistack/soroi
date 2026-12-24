"""FastAPI: app.add_middleware(MonitorMiddleware)."""

from soroi_monitor.asgi import MonitorMiddleware

__all__ = ["MonitorMiddleware"]
