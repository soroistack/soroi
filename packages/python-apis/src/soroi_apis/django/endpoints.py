from __future__ import annotations

import ast
import inspect
import re
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from functools import lru_cache
from typing import Any
from uuid import UUID

from django import forms
from django.conf import settings
from django.contrib.admindocs.views import simplify_regex
from django.contrib.auth import get_user_model
from django.contrib.auth.mixins import AccessMixin
from django.core.exceptions import BadRequest, PermissionDenied
from django.http import FileResponse, Http404, HttpRequest, HttpResponse, JsonResponse, StreamingHttpResponse
from django.http.response import HttpResponseRedirectBase
from django.shortcuts import redirect, render
from django.template.response import SimpleTemplateResponse
from django.urls import URLPattern, URLResolver, get_resolver
from django.urls.resolvers import RegexPattern
from django.utils.module_loading import import_string

from soroi_apis.answers import changed, errors, returns
from soroi_apis.branches import only_for
from soroi_apis.django.fields import form_shape, model_field, model_of, row_shape
from soroi_apis.document import Call, Endpoint, group_of, named_after
from soroi_apis.marks import marks_of
from soroi_apis.marshmallow_shape import loaded, made_by_schema
from soroi_apis.naming import capital, described, singular, thing_of, words
from soroi_apis.reading import read_code, read_guard, without
from soroi_apis.scope import Known, Place, Reader, Scope, scope_of
from soroi_apis.shape import Answer, Shape, object_of
from soroi_apis.sign_in import session_in
from soroi_apis.source import is_own
from soroi_apis.type_shape import shape_of
from soroi_apis.validation import problems_of
from soroi_apis.values import argument, data, known, status_of, text_of

PLACES = {"GET": "query", "POST": "form", "FILES": "files", "headers": "header", "META": "meta", "body": "json"}

CONVERTERS = {"IntConverter": int, "UUIDConverter": UUID}

ACTIONS = {"GET": "list", "POST": "create", "PUT": "update", "PATCH": "partial_update", "DELETE": "destroy"}

NEEDED = "This field is required."

WRONG = {
    "integer": "A valid integer is required.",
    "number": "A valid number is required.",
    "boolean": "Must be a valid boolean.",
    "email": "Enter a valid email address.",
    "url": "Enter a valid URL.",
    "uuid": "Must be a valid UUID.",
}

DISPLAY = re.compile(r"get_\w+_display$")

ROUTE_PARAMETER = re.compile(r"<(?:\w+:)?(\w+)>")


@dataclass
class Route:
    path: str
    parameters: dict[str, Shape]
    view: Any

    def facts(self, method: str) -> dict[str, Any]:
        return {"method": method, "path": self.path, "path_info": self.path}

    def given(self, method: str) -> dict[str, Known]:
        return {name: Known(shape=shape) for name, shape in self.parameters.items()}


def endpoints_of() -> Iterator[Endpoint]:
    for route in _routes(get_resolver(), "", {}):
        if hasattr(route.view, "cls"):
            from soroi_apis.django.rest import rest_endpoints

            yield from rest_endpoints(route)
        else:
            yield from _plain_endpoints(route)


def _routes(resolver: URLResolver, before: str, parameters: dict[str, Shape]) -> Iterator[Route]:
    for entry in resolver.url_patterns:
        text = str(entry.pattern)
        text = simplify_regex(text).lstrip("/") if isinstance(entry.pattern, RegexPattern) else text
        path = before + ROUTE_PARAMETER.sub(r"{\1}", text)
        names = ROUTE_PARAMETER.findall(text)
        kinds = {name: CONVERTERS.get(type(entry.pattern.converters.get(name)).__name__, str) for name in names}
        inside = {**parameters, **{name: shape_of(kind) for name, kind in kinds.items()}}
        if isinstance(entry, URLResolver):
            yield from _routes(entry, path, inside)
        elif isinstance(entry, URLPattern) and "{format}" not in path:
            yield Route(f"/{path}", inside, entry.callback)


def _plain_endpoints(route: Route) -> Iterator[Endpoint]:
    layers = layers_of(route.view)
    owner = getattr(route.view, "view_class", None)
    if owner:
        functions = {name.upper(): layers_of(getattr(owner, name, None)) for name in owner.http_method_names if name not in ("options", "head")}
        found = {method: [*layers[:-1], *inner] for method, inner in functions.items() if inner and is_own(inner[-1])}
    else:
        found = {method: layers for method in _methods(layers)} if layers and is_own(layers[-1]) else {}
    for method, functions in found.items():
        yield endpoint(route, method, functions[-1], owner, lambda method=method, functions=functions: _read(route, method, functions, owner), len(found) > 1)


def layers_of(function: Any) -> list[Any]:
    layers = []
    while function is not None:
        plain = getattr(function, "__func__", function)
        layers.extend([plain] if inspect.isfunction(plain) else [])
        function = getattr(function, "__wrapped__", None)
    return layers


def endpoint(route: Route, method: str, function: Any, owner: type | None, read: Callable[[], Call], shared: bool) -> Endpoint:
    name, about = described(function)
    group = group_of(route.path)
    action = "retrieve" if method == "GET" and route.path.rstrip("/").endswith("}") else ACTIONS.get(method, method)
    if owner or shared:
        name = name or named_after(action, thing_of(owner.__name__) if owner else singular(words(group)))
    return Endpoint(
        method=method,
        path=route.path,
        name=name or capital(words(function.__name__)),
        about=about,
        group=group,
        marks=[*marks_of(function), *(marks_of(owner) if owner else [])],
        read=read,
    )


def _methods(layers: list[Any]) -> list[str]:
    for layer in layers:
        allowed = _closed_over(layer, "request_method_list") if layer.__globals__["__name__"] == "django.views.decorators.http" else None
        if allowed:
            return [method for method in allowed if method not in ("HEAD", "OPTIONS")]
    scope = scope_of(layers[-1], _reader())
    if scope is None:
        return ["GET"]
    compared = [node for node in scope.nodes if isinstance(node, ast.Compare) and "request.method" in ast.unparse(node)]
    named = {part.value for node in compared for part in ast.walk(node) if isinstance(part, ast.Constant) and part.value in ACTIONS}
    if not named:
        call = Call()
        read_code(call, _given(scope, {}, None))
        return ["POST" if call.body else "GET"]
    answers = {method: returns(only_for(_given(scope, {}, None), {"method": method})) for method in ACTIONS if method in named | {"GET"}}
    return [method for method, found in answers.items() if not found or any(answer.status != 405 for answer in found)]


def _closed_over(function: Any, name: str) -> Any:
    names = function.__code__.co_freevars
    return function.__closure__[names.index(name)].cell_contents if name in names else None


def _given(scope: Scope, given: dict[str, Known], owner: type | None, request: type = HttpRequest) -> Scope:
    names = [argument.arg for argument in scope.function.args.args]
    first = {names[0]: Known(kind=owner)} if owner and names else {}
    request_name = names[1:2] if owner else names[:1]
    return Scope(scope.function, scope.names, scope.reader, {**given, **first, **{name: Known(kind=request) for name in request_name}}, scope.source)


def own_scope(function: Any, route: Route, method: str, owner: type | None, reader: Reader, request: type = HttpRequest) -> Scope | None:
    scope = scope_of(function, reader) if is_own(function) else None
    return only_for(_given(scope, route.given(method), owner, request), route.facts(method)) if scope else None


def read_middleware(call: Call, route: Route, method: str, reader: Reader) -> None:
    for cls in map(import_string, settings.MIDDLEWARE):
        for name in ("__call__", "process_request", "process_view") if isinstance(cls, type) and is_own(cls) else ():
            function = vars(cls).get(name)
            scope = own_scope(function, route, method, cls, reader) if function else None
            if scope:
                read_guard(call, scope)


def _read(route: Route, method: str, functions: list[Any], owner: type | None) -> Call:
    call = Call(path=object_of(dict(route.parameters)))
    reader = _reader()
    read_middleware(call, route, method, reader)
    if owner and issubclass(owner, AccessMixin):
        _needs_login(call)
    for layer in functions[:-1]:
        if layer.__globals__["__name__"] == "django.contrib.auth.decorators":
            _needs_login(call)
        scope = own_scope(layer, route, method, None, reader)
        if scope:
            read_guard(call, without(scope, functions))
    scope = own_scope(functions[-1], route, method, owner, reader)
    if scope is None:
        return call
    read_code(call, scope)
    answers = returns(scope)
    call.answers = [*answers, *errors(scope), *call.answers]
    if not any(answer.status < 300 for answer in answers):
        call.answers.append(Answer(200, is_page=True))
    return call


def _needs_login(call: Call) -> None:
    call.sign_in = session_in(settings.SESSION_COOKIE_NAME)
    call.answers.append(Answer(302, about="To the sign-in page, when nobody is signed in."))


@lru_cache(maxsize=None)
def _error_page(status: int) -> Any:
    return get_resolver().resolve_error_handler(status)


def _reader() -> Reader:
    def raised(error: Known) -> Answer | None:
        statuses = {Http404: 404, PermissionDenied: 403, BadRequest: 400}
        status = next((status for cls, status in statuses.items() if error.is_a(cls)), None)
        if status is None:
            return None
        handler = _error_page(status)
        scope = scope_of(handler, reader) if is_own(handler) else None
        found = returns(_given(scope, {}, None)) if scope else []
        return Answer(status, found[0].shape) if found else Answer(status, about=told(error))

    def refused(call: ast.Call, func: Known, scope: Scope) -> Answer | None:
        name = getattr(func.value, "__name__", "")
        return raised(Known(kind=Http404)) if name in ("get_object_or_404", "get_list_or_404") and not is_own(func.value) else None

    reader = Reader(django_attribute, django_call, django_answer, refused, raised, django_loads)
    return reader


def told(error: Known) -> str | None:
    parts = error.attributes["args"].parts if "args" in error.attributes else ()
    return text_of(parts[0]) if parts else None


def django_attribute(on: Known, name: str) -> Known | None:
    if on.is_a(HttpRequest):
        if name == "user":
            return Known(kind=get_user_model())
        return Known(place=Place(PLACES[name])) if name in PLACES else Known()
    if on.is_a(forms.BaseForm) and name in ("cleaned_data", "errors"):
        shape = form_shape(on.kind.base_fields)
        return Known(shape=shape if name == "cleaned_data" else problems(shape))
    return model_field(on, name) or problems_of(on, name)


def problems(shape: Shape) -> Shape:
    fields = shape.fields or {}
    needed = next((name for name, field in fields.items() if not field.optional), None)
    wrong = next((name for name, field in fields.items() if field.type in WRONG), None)
    if needed is None and wrong is None:
        return Shape("object")
    return Shape("object", example={needed: [NEEDED]} if needed else {wrong: [WRONG[fields[wrong].type]]})


def django_call(call: ast.Call, func: Known, scope: Scope) -> Known | None:
    if func.value is render or func.is_class(SimpleTemplateResponse):
        return Known(answer=Answer(200, is_page=True))
    if func.value is redirect:
        return Known(answer=Answer(302))
    if func.is_class((FileResponse, StreamingHttpResponse)):
        return Known(answer=Answer(200, about="The file."))
    if func.is_class(HttpResponse):
        return Known(answer=_response(call, func.value, scope))
    name = call.func.attr if isinstance(call.func, ast.Attribute) else ""
    if DISPLAY.match(name) and model_of(known(call.func.value, scope)):
        return Known(kind=str)
    if name in ("values", "values_list"):
        return _values(call, name, scope)
    return made_by_schema(call, func, scope)


def _response(call: ast.Call, cls: type, scope: Scope) -> Answer:
    status = status_of(argument(call, scope, 9 if cls is JsonResponse else 2, "status")) or cls.status_code
    if issubclass(cls, HttpResponseRedirectBase):
        return Answer(status)
    content = argument(call, scope, 0, "data", "content")
    if content.is_known:
        return Answer(status, data(content) if content.value not in ("", None) else None)
    is_written = bool(call.args) or any(keyword.arg == "content" for keyword in call.keywords)
    is_page = is_written and status == 200 and not any(keyword.arg == "content_type" for keyword in call.keywords) and cls is HttpResponse
    return Answer(status, is_page=is_page)


def _values(call: ast.Call, how: str, scope: Scope) -> Known | None:
    rows = known(call.func.value, scope)
    model = model_of(rows.item) if rows.item else None
    if model is None:
        return None
    names = [known(part, scope).value for part in call.args]
    row = row_shape(model, [name for name in names if isinstance(name, str)])
    if how == "values":
        return Known(item=Known(shape=row))
    fields = list(row.fields.values())
    is_flat = any(keyword.arg == "flat" for keyword in call.keywords)
    return Known(item=Known(shape=fields[0]) if is_flat else Known(parts=tuple(Known(shape=field) for field in fields)))


def django_answer(expr: ast.expr | None, scope: Scope) -> Answer:
    found = known(expr, scope) if expr else Known()
    return changed(found.answer or Answer(200), expr, scope)


def django_loads(call: ast.Call, func: Known, scope: Scope) -> Shape | None:
    if func.is_class(forms.BaseForm):
        return form_shape(func.value.base_fields)
    return loaded(call, func, scope)
