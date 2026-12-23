"""Flask: hibi.init(...), then hibi.flask.init_app(app)."""

from flask import got_request_exception, request

import hibi


def _on_exception(sender, exception, **extra):
    hibi.capture_exception(
        exception,
        request={"method": request.method, "url": request.url, "headers": dict(request.headers)},
        tags={"route": request.url_rule.rule} if request.url_rule else None,
    )


def init_app(app) -> None:
    # Flask sends this signal for unhandled errors only. abort(404) and other HTTP errors stay out.
    got_request_exception.connect(_on_exception, app, weak=False)
