"""Django: add "soroi_monitor.django.MonitorMiddleware" to MIDDLEWARE and call soroi_monitor.init() in settings.py."""

from django.core.exceptions import PermissionDenied, SuspiciousOperation
from django.http import Http404

import soroi_monitor

# Django turns these into 404, 403 and 400 pages. They are not bugs.
_CLIENT_ERRORS = (Http404, PermissionDenied, SuspiciousOperation)


class MonitorMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        return self.get_response(request)

    def process_exception(self, request, exception):
        if isinstance(exception, _CLIENT_ERRORS):
            return None
        user = getattr(request, "user", None)
        soroi_monitor.capture_exception(
            exception,
            request={
                "method": request.method,
                "url": request.build_absolute_uri(),
                "headers": dict(request.headers),
            },
            user={"id": str(user.pk), "email": getattr(user, "email", None)}
            if user is not None and getattr(user, "is_authenticated", False)
            else None,
            tags={"route": request.resolver_match.route} if getattr(request, "resolver_match", None) else None,
        )
        return None
