from __future__ import annotations

import ast
import inspect
import os
from collections.abc import Iterator, Sequence
from enum import Enum
from functools import lru_cache
from http import HTTPStatus
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request, Response, params
from fastapi.dependencies.models import Dependant
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, StreamingResponse
from fastapi.routing import APIRoute, RouteContext, iter_route_contexts
from fastapi.security import APIKeyCookie, APIKeyHeader, APIKeyQuery, HTTPBasic
from fastapi.security.base import SecurityBase
from starlette.exceptions import HTTPException as AnyHTTPException
from starlette.requests import HTTPConnection

from soroi_apis.answers import errors, handled, refusal, returns
from soroi_apis.document import Call, Endpoint, Settings, group_of, read_document
from soroi_apis.marks import marks_of
from soroi_apis.naming import capital, described, docstring_text, header_name, words
from soroi_apis.page import ONE_YEAR, asset, document_json, page_html
from soroi_apis.reading import read_code
from soroi_apis.scope import Known, Place, Reader, Scope, scope_of
from soroi_apis.shape import Answer, Shape, object_of
from soroi_apis.sign_in import BASIC, KEY_HEADER, SignIn, bearer, key_in, scheme_in, session_in, sign_in_read_by
from soroi_apis.source import is_own
from soroi_apis.tables import column_of
from soroi_apis.type_shape import field_name, field_shape, shape_of
from soroi_apis.validation import REFUSED_INPUT, missing, problems_of, wrong_type
from soroi_apis.values import argument, data, known, status_of, text_of

PLAIN = 0

FILES = (FileResponse, StreamingResponse)


def add_docs(
    app: FastAPI,
    *,
    name: str | None = None,
    about: str | None = None,
    path: str = "/docs",
    access: str | Sequence[params.Depends] = "local",
    routes: list[str] | None = None,
    servers: list[dict[str, str]] | None = None,
    sign_in: str | None = None,
) -> None:
    path = f"/{path.strip('/')}"
    settings = Settings(name or app.title, about or app.description or None, routes or ["*"], servers or [], sign_in)
    guards = _guards(app, access)
    for route in app.router.routes:
        if getattr(route, "path", None) == path and route.endpoint.__module__ != "fastapi.applications":
            raise ValueError(f"This app already has a route at {path}. Give add_docs another path.")

    @lru_cache(maxsize=None)
    def document() -> dict[str, Any]:
        return read_document(settings, _endpoints(app))

    def page(request: Request) -> HTMLResponse:
        return HTMLResponse(page_html(settings.name, f"{request.scope.get('root_path', '').rstrip('/')}{path}"))

    def doc(request: Request) -> Response:
        return Response(document_json(document(), str(request.base_url)), media_type="application/json")

    def script() -> Response:
        return _asset("apis.js")

    def style() -> Response:
        return _asset("apis.css")

    pages = {path: page, f"{path}/apis.json": doc, f"{path}/apis.js": script, f"{path}/apis.css": style}
    app.router.routes[:0] = [
        APIRoute(address, show, dependencies=guards, include_in_schema=False, response_model=None) for address, show in pages.items()
    ]


def _guards(app: FastAPI, access: str | Sequence[params.Depends]) -> list[params.Depends]:
    def only_local() -> None:
        if not (app.debug or os.environ.get("SOROI_APIS_LOCAL") == "1" or os.environ.get("FASTAPI_ENV") == "development"):
            raise HTTPException(404)

    if access == "local":
        return [Depends(only_local)]
    if access == "everybody":
        return []
    if isinstance(access, str) or not access:
        raise ValueError('access is "local", "everybody" or a list of dependencies, like [Depends(only_staff)].')
    return list(access)


def _asset(name: str) -> Response:
    found = asset(name)
    return Response(found.content, media_type=found.type, headers={"Cache-Control": ONE_YEAR})


def _endpoints(app: FastAPI) -> Iterator[Endpoint]:
    for route in iter_route_contexts(app.router.routes):
        if not isinstance(route.original_route, APIRoute) or not route.include_in_schema or not is_own(inspect.unwrap(route.endpoint)):
            continue
        name, about = described(route.endpoint)
        written_about = inspect.cleandoc(route.endpoint.__doc__ or "").split("\f")[0].strip()
        tag = route.tags[0].value if route.tags and isinstance(route.tags[0], Enum) else next(iter(route.tags), None)
        for method in sorted(route.methods):
            yield Endpoint(
                method=method,
                path=route.path_format,
                name=route.summary or name or capital(words(route.name)),
                about=route.description if route.description != written_about else docstring_text(written_about) if route.summary else about,
                group=capital(words(tag)) if tag else group_of(route.path_format),
                marks=marks_of(route.endpoint),
                read=lambda route=route: _read(app, route),
            )


def _read(app: FastAPI, route: RouteContext) -> Call:
    reader = _reader(app)
    root, *dependencies = _flat(route.dependant)
    call = Call()
    _read_dependencies(call, dependencies, reader)
    _read_params(call, [root, *dependencies])
    call.body, call.body_type = _body(route, [root, *dependencies])
    invalid = _invalid(call)
    scope = scope_of(inspect.unwrap(route.endpoint), reader)
    if scope:
        read_code(call, scope)
    call.answers = [*_answers(route, scope), *(errors(scope) if scope else []), *_declared(route), *call.answers]
    if invalid:
        call.answers.append(_refused_input(app, invalid, reader))
    return call


def _flat(dependant: Dependant) -> list[Dependant]:
    return [dependant, *(inner for child in dependant.dependencies for inner in _flat(child))]


def _read_dependencies(call: Call, dependencies: list[Dependant], reader: Reader) -> None:
    schemes: list[tuple[SignIn, bool]] = []
    for dependency in dependencies:
        target = inspect.unwrap(dependency.call)
        if isinstance(target, SecurityBase):
            scheme = _scheme(target, call)
            schemes.extend([(scheme, target.auto_error)] if scheme else [])
            call.answers.extend([refusal(401, "detail", "Not authenticated")] if target.auto_error else [])
            continue
        scope = _dependency_scope(target, reader)
        if scope is None:
            continue
        refused = errors(scope)
        own = _own_sign_in(dependency, scope) if any(answer.status in (401, 403) for answer in refused) else None
        schemes.extend([(own, False)] if own else [])
        call.answers.extend(refused)
        read_code(call, scope)
    is_refused = any(answer.status in (401, 403) for answer in call.answers)
    call.sign_in = next((scheme for scheme, always in schemes if always or is_refused), None)


def _dependency_scope(target: Any, reader: Reader) -> Scope | None:
    if inspect.isfunction(target) or inspect.ismethod(target):
        function = target
    else:
        function = target.__init__ if isinstance(target, type) else type(target).__call__
    function = getattr(function, "__func__", function)
    return scope_of(function, reader) if inspect.isfunction(function) and is_own(function) else None


def _own_sign_in(dependency: Dependant, scope: Scope) -> SignIn | None:
    header = next((field.alias for field in dependency.header_params if KEY_HEADER.search(field.alias)), None)
    if header is None:
        return sign_in_read_by(scope)
    return bearer(scheme_in(scope)) if header.lower() == "authorization" else key_in(header_name(header))


def _scheme(scheme: SecurityBase, call: Call) -> SignIn | None:
    if isinstance(scheme, APIKeyHeader):
        return key_in(scheme.model.name)
    if isinstance(scheme, APIKeyCookie):
        return session_in(scheme.model.name)
    if isinstance(scheme, APIKeyQuery):
        call.query.put(scheme.model.name, Shape("string", about="Your key.", example="{{apiKey}}"))
        return None
    return BASIC if isinstance(scheme, HTTPBasic) else bearer()


def _read_params(call: Call, dependants: list[Dependant]) -> None:
    for dependant in dependants:
        for among, fields in ((call.path, dependant.path_params), (call.query, dependant.query_params), (call.headers, dependant.header_params)):
            for field in fields:
                if field.field_info.include_in_schema and not (call.sign_in and field.alias.lower() == call.sign_in.header.lower()):
                    among.fields.update(_param(field, among is call.headers))


def _param(field: Any, is_header: bool) -> dict[str, Shape]:
    model = field.field_info.annotation
    named = header_name if is_header else str
    if hasattr(model, "__pydantic_fields__"):
        fields = {field_name(info, name, False): field_shape(info, name) for name, info in model.__pydantic_fields__.items()}
        return {named(name.replace("_", "-") if is_header else name): shape for name, shape in fields.items()}
    return {named(field.alias): field_shape(field.field_info, field.name)}


def _body(route: RouteContext, dependants: list[Dependant]) -> tuple[Shape | None, str]:
    fields = {field.name: field for dependant in dependants for field in dependant.body_params}
    if not fields:
        return None, "json"
    first = next(iter(fields.values())).field_info
    kind = "form" if isinstance(first, params.Form) else "json"
    if not route._embed_body_fields:
        return field_shape(first, ""), kind
    return object_of({
        field.alias: Shape("file", about=field.field_info.description, optional=not field.field_info.is_required())
        if isinstance(field.field_info, params.File) and field.field_info.annotation is bytes
        else field_shape(field.field_info, field.name)
        for field in fields.values()
    }), kind


def _answers(route: RouteContext, scope: Scope | None) -> list[Answer]:
    status = route.status_code or 200
    response_class = getattr(route.response_class, "value", route.response_class)
    if issubclass(response_class, HTMLResponse):
        return [Answer(status, is_page=True)]
    if issubclass(response_class, FILES):
        return [Answer(status, about="The file.")]
    found = returns(scope) if scope else []
    made = [answer for answer in found if answer.status != PLAIN]
    plain = [answer.shape for answer in found if answer.status == PLAIN and answer.shape]
    if made and not plain:
        return made
    model = _model_shape(route) if route.response_model else None
    written = next((shape for shape in plain if shape.type != "any"), None)
    shape = written if written and (model is None or _is_open(model)) else model
    shape = shape if model or shape is None else shape.retyped("decimal", "number")
    return [Answer(status, None if status == 204 else shape), *made]


def _model_shape(route: RouteContext) -> Shape:
    shape = shape_of(route.response_model, output=True)
    only, left_out = route.response_model_include, route.response_model_exclude
    target = shape.item or shape
    if target.fields and (only or left_out):
        target.fields = {name: field for name, field in target.fields.items() if (not only or name in only) and name not in (left_out or ())}
    return shape


def _is_open(shape: Shape) -> bool:
    return shape.type in ("any", "object", "array") and not shape.fields and (shape.item is None or _is_open(shape.item))


def _declared(route: RouteContext) -> list[Answer]:
    answers = []
    for status, told in route.responses.items():
        if not str(status).isdigit():
            continue
        shape = shape_of(told["model"], output=True) if told.get("model") else None
        example = told.get("content", {}).get("application/json", {}).get("example")
        answers.append(Answer(int(status), Shape("object", example=example) if example else shape, told.get("description")))
    return answers


def _invalid(call: Call) -> dict[str, Any] | None:
    places = {"path": call.path, "query": call.query, "header": call.headers, "body": call.body or object_of({})}
    fields = [(where, name, shape) for where, place in places.items() for name, shape in (place.fields or {}).items()]
    needed = [(where, name) for where, name, shape in fields if where != "path" and not shape.optional]
    typed = [(shape.type, where, name) for where, name, shape in fields if shape.type in ("integer", "number")]
    if needed:
        return missing(*next((place for place in needed if place[0] == "body"), needed[0]))
    return wrong_type(*typed[0]) if typed else None


def _refused_input(app: FastAPI, problem: dict[str, Any], reader: Reader) -> Answer:
    problems = Known(shape=Shape("array", example=[problem]))
    handler = app.exception_handlers.get(RequestValidationError)
    if handler and is_own(handler):
        own = handled(handler, Known(kind=RequestValidationError, attributes={"errors": problems}), reader)
        return Answer(own.status, own.shape, REFUSED_INPUT) if own else Answer(422, about=REFUSED_INPUT)
    return Answer(422, object_of({"detail": problems.shape}), REFUSED_INPUT)


def _reader(app: FastAPI) -> Reader:
    def raised(error: Known) -> Answer | None:
        if not isinstance(error.kind, type):
            return None
        status = status_of(error.attributes.get("status_code", Known())) if error.is_a(AnyHTTPException) else None
        handlers = app.exception_handlers
        handler = handlers.get(status) or next((handlers[cls] for cls in error.kind.__mro__ if cls in handlers), None)
        if handler and is_own(handler):
            return handled(handler, error, reader)
        if status is None:
            return None
        detail = error.attributes.get("detail", Known(value=HTTPStatus(status).phrase))
        return Answer(status, object_of({"detail": data(detail)}), text_of(detail))

    reader = Reader(_attribute, _call, _answer, _nothing, raised, _nothing)
    return reader


def _attribute(on: Known, name: str) -> Known | None:
    if on.is_a(HTTPConnection) and name in ("query_params", "headers"):
        return Known(place=Place("query" if name == "query_params" else "header"))
    return column_of(on, name) or problems_of(on, name)


def _call(call: ast.Call, func: Known, scope: Scope) -> Known | None:
    if func.owner and func.owner.is_a(Request) and func.value.__name__ in ("json", "body", "form"):
        return Known(place=Place("form" if func.value.__name__ == "form" else "json"))
    if not func.is_class(Response):
        return None
    status = status_of(argument(call, scope, 1, "status_code")) or (307 if func.is_class(RedirectResponse) else 200)
    content = argument(call, scope, 0, "content")
    if func.is_class(HTMLResponse):
        return Known(answer=Answer(status, is_page=True))
    if func.is_class(FILES):
        return Known(answer=Answer(status, about="The file."))
    if func.is_class(RedirectResponse) or status == 204 or not content.is_known or content.value is None:
        return Known(answer=Answer(status))
    shape = data(content)
    return Known(answer=Answer(status, shape, text_of(content) if func.is_class(JSONResponse) and status >= 400 else None))


def _answer(expr: ast.expr | None, scope: Scope) -> Answer:
    found = known(expr, scope) if expr else Known(value=None)
    return found.answer or Answer(PLAIN, data(found))


def _nothing(*_: object) -> None:
    return None
