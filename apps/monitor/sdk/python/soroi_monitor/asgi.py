"""FastAPI, Starlette and any ASGI app: app.add_middleware(MonitorMiddleware)."""

import soroi_monitor


class MonitorMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        try:
            await self.app(scope, receive, send)
        except Exception as error:
            headers = {key.decode("latin-1"): value.decode("latin-1") for key, value in scope.get("headers", [])}
            host = headers.get("host", "localhost")
            query = scope.get("query_string", b"").decode("latin-1")
            url = f"{scope.get('scheme', 'http')}://{host}{scope.get('path', '/')}" + (f"?{query}" if query else "")
            route = scope.get("route")
            soroi_monitor.capture_exception(
                error,
                request={"method": scope.get("method", "GET"), "url": url, "headers": headers},
                tags={"route": route.path} if route is not None and hasattr(route, "path") else None,
            )
            raise
