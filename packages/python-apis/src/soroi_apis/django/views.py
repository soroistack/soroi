from __future__ import annotations

import os
from collections.abc import Callable
from contextlib import ExitStack
from functools import lru_cache, wraps
from typing import Any

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.db import connections
from django.http import Http404, HttpRequest, HttpResponse
from django.utils.module_loading import import_string

from soroi_apis.django.endpoints import endpoints_of
from soroi_apis.document import Settings, read_document
from soroi_apis.page import ONE_YEAR, asset, document_json, page_html

View = Callable[[HttpRequest], HttpResponse]


def _only_local(view: View) -> View:
    def show(request: HttpRequest) -> HttpResponse:
        if not (settings.DEBUG or os.environ.get("SOROI_APIS_LOCAL") == "1"):
            raise Http404
        return view(request)

    return show


def _guard(access: Any) -> Callable[[View], View]:
    if access == "local":
        return _only_local
    if access == "everybody":
        return lambda view: view
    if access == "staff":
        from django.contrib.admin.views.decorators import staff_member_required

        return staff_member_required
    if isinstance(access, str) and "." in access:
        return import_string(access)
    if not callable(access):
        raise ImproperlyConfigured('SOROI_APIS["access"] is "local", "everybody", "staff" or a decorator, like "shop.access.only_partners".')
    return access


def _guarded(view: View) -> View:
    @wraps(view)
    def show(request: HttpRequest) -> HttpResponse:
        return _guard(_given("access", "local"))(view)(request)

    return show


def _given(name: str, usual: Any) -> Any:
    return getattr(settings, "SOROI_APIS", {}).get(name, usual)


@lru_cache(maxsize=None)
def _document() -> dict[str, Any]:
    told = Settings(_given("name", "API"), _given("about", None), _given("routes", ["*"]), _given("servers", []), _given("sign_in", None))
    with ExitStack() as without_database:
        for connection in connections.all():
            without_database.enter_context(connection.execute_wrapper(_refuse_query))
        return read_document(told, endpoints_of())


def _refuse_query(*_: Any) -> None:
    raise RuntimeError("The API docs read your code, never your database.")


@_guarded
def page(request: HttpRequest) -> HttpResponse:
    return HttpResponse(page_html(_given("name", "API"), request.path))


@_guarded
def document(request: HttpRequest) -> HttpResponse:
    site = request.build_absolute_uri(f"{request.META.get('SCRIPT_NAME', '')}/")
    return HttpResponse(document_json(_document(), site), content_type="application/json")


@_guarded
def script(request: HttpRequest) -> HttpResponse:
    return _asset("apis.js")


@_guarded
def style(request: HttpRequest) -> HttpResponse:
    return _asset("apis.css")


def _asset(name: str) -> HttpResponse:
    found = asset(name)
    return HttpResponse(found.content, content_type=found.type, headers={"Cache-Control": ONE_YEAR})
