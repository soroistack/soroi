from __future__ import annotations

import ast
import inspect
import os
import re
from collections.abc import Callable, Iterator
from dataclasses import dataclass, replace
from functools import lru_cache, wraps
from types import FunctionType
from typing import Any
from uuid import UUID

from flask import (
    Blueprint,
    Flask,
    Response,
    abort,
    current_app,
    jsonify,
    make_response,
    redirect,
    render_template,
    render_template_string,
    request,
    send_file,
    send_from_directory,
)
from flask.json.provider import DefaultJSONProvider
from werkzeug.exceptions import HTTPException, default_exceptions
from werkzeug.http import HTTP_STATUS_CODES
from werkzeug.local import LocalProxy
from werkzeug.routing import Rule
from werkzeug.wrappers import Response as AnyResponse

from soroi_apis.answers import changed, errors, handled, refusal, returns
from soroi_apis.branches import only_for
from soroi_apis.document import Call, Endpoint, Settings, group_of, named_after, read_document
from soroi_apis.marks import marks_of
from soroi_apis.marshmallow_shape import loaded, made_by_schema, marshmallow_problems
from soroi_apis.naming import capital, described, singular, thing_of, words
from soroi_apis.page import ONE_YEAR, asset, document_json, page_html
from soroi_apis.reading import read_code, read_guard, without
from soroi_apis.scope import Known, Place, Reader, Scope, scope_of
from soroi_apis.shape import Answer, Shape, object_of
from soroi_apis.sign_in import BASIC, SignIn, bearer, key_in, session_in
from soroi_apis.source import is_own
from soroi_apis.tables import column_of
from soroi_apis.type_shape import shape_of
from soroi_apis.validation import REFUSED_INPUT, problems_of
from soroi_apis.values import argument, data, dated, known, status_of, text_of

PLACES = {
    "args": "query",
    "values": "query",
    "headers": "header",
    "json": "json",
    "get_json": "json",
    "data": "json",
    "get_data": "json",
    "form": "form",
    "files": "files",
}

PARAMETER = re.compile(r"<(?:(\w+)(?:\(([^)]*)\))?:)?(\w+)>")

PARAMETER_TYPES = {"int": int, "float": float, "uuid": UUID}

METHODS = ("GET", "POST", "PUT", "PATCH", "DELETE")

ACTIONS = {"POST": "create", "PUT": "update", "PATCH": "partial_update", "DELETE": "destroy"}

OR_404 = {"get_or_404", "first_or_404", "one_or_404"}

USUAL_BLUEPRINT = re.compile(r"api|main|^(v\d+|bp|blueprint|routes|core)$", re.IGNORECASE)

HTTP_DATES = {"date": "Thu, 14 Jan 2027 00:00:00 GMT", "date and time": "Thu, 14 Jan 2027 09:30:00 GMT"}


@dataclass
class View:
    function: FunctionType
    layers: list[FunctionType]
    owner: type | None


def add_docs(
    app: Flask,
    *,
    name: str = "API",
    about: str | None = None,
    path: str = "/docs",
    access: str | Callable[[Callable[..., Any]], Callable[..., Any]] = "local",
    routes: list[str] | None = None,
    servers: list[dict[str, str]] | None = None,
    sign_in: str | None = None,
) -> None:
    path = f"/{path.strip('/')}"
    settings = Settings(name, about, routes or ["*"], servers or [], sign_in)
    guard = _guard(access)
    if any(rule.rule == path for rule in app.url_map.iter_rules()):
        raise ValueError(f"This app already has a route at {path}. Give add_docs another path.")

    @lru_cache(maxsize=None)
    def document() -> dict[str, Any]:
        return read_document(settings, _endpoints(app))

    def page() -> Response:
        return Response(page_html(settings.name, f"{request.script_root}{path}"), mimetype="text/html")

    def doc() -> Response:
        return Response(document_json(document(), request.url_root), mimetype="application/json")

    def script() -> Response:
        return _asset("apis.js")

    def style() -> Response:
        return _asset("apis.css")

    docs = Blueprint("soroi_apis", __name__, url_prefix=path)
    for address, show in {"": page, "/apis.json": doc, "/apis.js": script, "/apis.css": style}.items():
        docs.add_url_rule(address, show.__name__, guard(show))
    app.register_blueprint(docs)


def _guard(access: Any) -> Callable[[Callable[..., Any]], Callable[..., Any]]:
    def only_local(view: Callable[..., Any]) -> Callable[..., Any]:
        @wraps(view)
        def show() -> Any:
            if not (current_app.debug or os.environ.get("SOROI_APIS_LOCAL") == "1"):
                abort(404)
            return view()

        return show

    if access == "local":
        return only_local
    if access == "everybody":
        return lambda view: view
    if not callable(access):
        raise ValueError('access is "local", "everybody" or a decorator, like login_required.')
    return access


def _asset(name: str) -> Response:
    found = asset(name)
    return Response(found.content, content_type=found.type, headers={"Cache-Control": ONE_YEAR})


def _endpoints(app: Flask) -> Iterator[Endpoint]:
    for rule in app.url_map.iter_rules():
        if rule.endpoint == "static" or rule.endpoint.startswith("soroi_apis."):
            continue
        for method in (method for method in METHODS if method in rule.methods):
            view = _view(app.view_functions[rule.endpoint], method)
            if view:
                yield _endpoint(app, rule, method, view)


def _view(function: Any, method: str) -> View | None:
    layers = _layers(function)
    owner = getattr(function, "view_class", None)
    if owner:
        inner = _layers(getattr(owner, method.lower(), None) or getattr(owner, "dispatch_request", None))
        layers = [*layers[:-1], *inner]
    if not layers or not is_own(layers[-1]):
        return None
    return View(layers[-1], layers[:-1], owner)


def _layers(function: Any) -> list[FunctionType]:
    layers = []
    while function is not None:
        plain = getattr(function, "__func__", function)
        layers.extend([plain] if inspect.isfunction(plain) else [])
        function = getattr(function, "__wrapped__", None)
    return layers


def _endpoint(app: Flask, rule: Rule, method: str, view: View) -> Endpoint:
    path = PARAMETER.sub(r"{\3}", rule.rule)
    blueprint = rule.endpoint.rpartition(".")[0].rpartition(".")[2]
    group = capital(words(blueprint)) if blueprint and not USUAL_BLUEPRINT.search(blueprint) else group_of(path)
    name, about = described(view.function)
    action = ACTIONS.get(method, "retrieve" if path.endswith("}") else "list")
    if view.owner:
        name = name or named_after(action, thing_of(view.owner.__name__))
    elif len(rule.methods - {"HEAD", "OPTIONS"}) > 1:
        name = name or named_after(action, singular(words(group)))
    return Endpoint(
        method=method,
        path=path,
        name=name or capital(words(view.function.__name__)),
        about=about,
        group=group,
        marks=[*marks_of(view.function), *(marks_of(view.owner) if view.owner else [])],
        read=lambda: _read(app, rule, method, view),
    )


def _read(app: Flask, rule: Rule, method: str, view: View) -> Call:
    call = Call(path=object_of(dict(_parameter(*found) for found in PARAMETER.findall(rule.rule))))
    blueprints = _blueprints(rule.endpoint)
    reader = _reader(app, blueprints)
    facts = {"method": method, "endpoint": rule.endpoint, "path": rule.rule, "blueprint": blueprints[0] if blueprints else None}
    for function in _before(app, blueprints):
        _read_guard(call, app, function, reader, facts)
    for layer in view.layers:
        _read_guard(call, app, layer, reader, facts, view)
    given = {name: Known(shape=shape) for name, shape in call.path.fields.items()}
    scope = scope_of(view.function, reader, {**given, "self": Known(kind=view.owner)} if view.owner else given)
    if scope is None:
        return call
    scope = only_for(scope, facts)
    inputs = read_code(call, scope)
    reader.needed = next((name for name, shape in (call.body.fields if call.body else {}).items() if not shape.optional), reader.needed)
    invalid = [reader.raised(Known(kind=_refusal_of(model))) for model in inputs.models]
    answers = [*returns(scope), *errors(scope), *(replace(answer, about=REFUSED_INPUT) for answer in invalid if answer), *call.answers]
    call.answers = [replace(answer, shape=None) if answer.shape and answer.shape.example == "" else answer for answer in answers]
    if isinstance(app.json, DefaultJSONProvider):
        call.answers = [replace(answer, shape=dated(answer.shape, HTTP_DATES) if answer.shape else None) for answer in call.answers]
    return call


def _parameter(converter: str, choices: str, name: str) -> tuple[str, Shape]:
    if converter == "any":
        return name, Shape("string", options=[choice.strip(" '\"") for choice in choices.split(",")])
    return name, shape_of(PARAMETER_TYPES.get(converter, str))


def _blueprints(endpoint: str) -> list[str]:
    names = endpoint.split(".")[:-1]
    return [".".join(names[:end]) for end in range(len(names), 0, -1)]


def _before(app: Flask, blueprints: list[str]) -> list[FunctionType]:
    functions = [function for name in (None, *reversed(blueprints)) for function in app.before_request_funcs.get(name, [])]
    return [layer for function in functions for layer in _layers(function)]


def _read_guard(call: Call, app: Flask, function: FunctionType, reader: Reader, facts: dict[str, Any], view: View | None = None) -> None:
    if not is_own(function):
        known_guard = _library_guard(app, function)
        if known_guard:
            call.sign_in, answer = call.sign_in or known_guard[0], known_guard[1]
            call.answers.append(answer)
        return
    scope = scope_of(function, reader)
    if scope:
        read_guard(call, only_for(without(scope, [view.function, *view.layers] if view else []), facts))


def _library_guard(app: Flask, function: FunctionType) -> tuple[SignIn, Answer] | None:
    library = function.__globals__.get("__name__", "").split(".")[0]
    if library == "flask_login":
        return session_in(app.config["SESSION_COOKIE_NAME"]), Answer(401)
    if library == "flask_jwt_extended":
        return bearer(app.config.get("JWT_HEADER_TYPE") or "Bearer"), refusal(401, app.config.get("JWT_ERROR_MESSAGE_KEY", "msg"), "Missing Authorization Header")
    if library == "flask_httpauth":
        auth = next((cell.cell_contents for cell in function.__closure__ or () if hasattr(cell.cell_contents, "scheme")), None)
        if auth is None:
            return None
        scheme = BASIC if auth.scheme == "Basic" else bearer(auth.scheme or "Bearer")
        return key_in(auth.header) if auth.header else scheme, Answer(401)
    return None


def _refusal_of(model: type) -> type:
    if hasattr(model, "__pydantic_fields__"):
        from pydantic import ValidationError
    else:
        from marshmallow import ValidationError
    return ValidationError


def _reader(app: Flask, blueprints: list[str]) -> Reader:
    def attribute(on: Known, name: str) -> Known | None:
        if isinstance(on.live, LocalProxy):
            return _of_request(name) if on.live is request else Known()
        if name == "code" and on.is_a(HTTPException) and name not in on.attributes:
            return Known(value=on.kind.code)
        return column_of(on, name) or problems_of(on, name) or marshmallow_problems(on, name, reader.needed)

    def raised(error: Known) -> Answer | None:
        if not isinstance(error.kind, type):
            return None
        status = None
        if error.is_a(HTTPException):
            status = status_of(error.attributes.get("code", Known(value=error.kind.code)))
            usual = {"code": status, "name": HTTP_STATUS_CODES.get(status, "Unknown Error"), "description": error.kind.description}
            told = {name: value for name, value in error.attributes.items() if value.is_known and value.value is not None}
            error = replace(error, attributes={**{name: Known(value=value) for name, value in usual.items()}, **told})
        handler = _handler(app, blueprints, status, error.kind)
        answer = handled(handler, error, reader) if handler and is_own(handler) else None
        if answer:
            return replace(answer, status=answer.status or status or 200)
        if status is None:
            return None
        description = error.attributes["description"]
        return Answer(status, about=text_of(description) if description.value != error.kind.description else None)

    def refused(call: ast.Call, func: Known, scope: Scope) -> Answer | None:
        if func.value is abort:
            target = argument(call, scope, 0, "code")
            status = status_of(target)
            if target.answer:
                return target.answer
            description = argument(call, scope, 1, "description")
            return raised(_http_error(status, description)) if status else None
        name = call.func.attr if isinstance(call.func, ast.Attribute) else getattr(call.func, "id", "")
        if name in OR_404 and not is_own(func.value):
            return raised(_http_error(404, argument(call, scope, 9, "description")))
        return None

    reader = Reader(attribute, _call, _answer, refused, raised, loaded)
    return reader


def _http_error(status: int, description: Known) -> Known:
    return Known(kind=default_exceptions.get(status, HTTPException), attributes={"code": Known(value=status), "description": description})


def _handler(app: Flask, blueprints: list[str], status: int | None, kind: type) -> Any:
    for code in (status, None):
        for name in (*blueprints, None):
            handlers = app.error_handler_spec[name][code]
            found = next((handlers[cls] for cls in kind.__mro__ if cls in handlers), None)
            if found:
                return found
    return None


def _of_request(name: str) -> Known:
    if name == "authorization":
        return Known(place=Place("header", "Authorization"))
    return Known(place=Place(PLACES[name])) if name in PLACES else Known()


def _call(call: ast.Call, func: Known, scope: Scope) -> Known | None:
    if func.place and isinstance(call.func, ast.Attribute) and call.func.attr in ("get_json", "get_data"):
        return func
    if func.value is jsonify:
        return Known(answer=Answer(200, _jsonified(call, scope)))
    if func.value is make_response:
        inner = _answered(known(call.args[0], scope)) if call.args else Answer(200)
        return Known(answer=replace(inner, status=status_of(argument(call, scope, 1)) or inner.status))
    if func.value is redirect:
        return Known(answer=Answer(status_of(argument(call, scope, 1, "code")) or 302))
    if func.value is send_file or func.value is send_from_directory:
        return Known(answer=Answer(200, about="The file."))
    if func.value is render_template or func.value is render_template_string:
        return Known(answer=Answer(200, is_page=True))
    if func.is_class(AnyResponse):
        content = argument(call, scope, 0, "response")
        status = status_of(argument(call, scope, 1, "status")) or 200
        return Known(answer=Answer(status, data(content) if content.is_known else None))
    if func.is_class(str) and call.args and known(call.args[0], scope).is_a(HTTPException):
        told = known(call.args[0], scope).attributes
        return Known(value="{} {}: {}".format(*(text_of(told[name]) for name in ("code", "name", "description")))) if told else None
    if func.owner and func.owner.is_a(HTTPException) and getattr(func.value, "__name__", "") == "get_response":
        return Known(answer=Answer(status_of(func.owner.attributes["code"]) or 0))
    return made_by_schema(call, func, scope)


def _jsonified(call: ast.Call, scope: Scope) -> Shape:
    if call.keywords:
        return object_of({keyword.arg: data(known(keyword.value, scope)) for keyword in call.keywords if keyword.arg})
    if len(call.args) == 1:
        return data(known(call.args[0], scope))
    return Shape("array", item=data(known(call.args[0], scope)) if call.args else None)


def _answer(expr: ast.expr | None, scope: Scope) -> Answer:
    if isinstance(expr, ast.Tuple) and len(expr.elts) > 1:
        status = known(expr.elts[1], scope)
        inner = _answer(expr.elts[0], scope)
        if data(status).type == "object":
            status = known(expr.elts[2], scope) if len(expr.elts) > 2 else Known(value=inner.status)
        return replace(inner, status=status_of(status) or _status_text(status))
    return changed(_answered(known(expr, scope) if expr else Known()), expr, scope)


def _answered(found: Known) -> Answer:
    if found.answer:
        return found.answer
    if found.parts:
        return replace(_answered(found.parts[0]), status=status_of(found.parts[1]) or 200 if len(found.parts) > 1 else 200)
    return Answer(200, data(found))


def _status_text(found: Known) -> int:
    text = str(found.value)[:3] if isinstance(found.value, str) else ""
    return int(text) if text.isdigit() else 0
