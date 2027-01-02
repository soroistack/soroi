from __future__ import annotations

import json
import logging
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from fnmatch import fnmatchcase
from typing import Any

from soroi_apis.marks import AnswerFieldMark, AnswerMark, EndpointMark, InputMark, Mark
from soroi_apis.naming import capital, plural, singular, words
from soroi_apis.shape import Answer, Shape, object_of
from soroi_apis.sign_in import SignIn

MESSAGES = ("detail", "message", "error", "msg")

logger = logging.getLogger("soroi_apis")


@dataclass
class Settings:
    name: str = "API"
    about: str | None = None
    routes: list[str] = field(default_factory=lambda: ["*"])
    servers: list[dict[str, str]] = field(default_factory=list)
    sign_in: str | None = None


@dataclass
class Call:
    path: Shape = field(default_factory=lambda: object_of({}))
    query: Shape = field(default_factory=lambda: object_of({}))
    headers: Shape = field(default_factory=lambda: object_of({}))
    body: Shape | None = None
    body_type: str = "json"
    answers: list[Answer] = field(default_factory=list)
    sign_in: SignIn | None = None


@dataclass
class Endpoint:
    method: str
    path: str
    name: str
    about: str | None
    group: str
    marks: list[Mark]
    read: Callable[[], Call]


def read_document(settings: Settings, endpoints: Iterable[Endpoint]) -> dict[str, Any]:
    headers: dict[str, str] = {}
    values: dict[str, dict[str, Any]] = {}
    listed = []
    for endpoint in endpoints:
        told = [mark for mark in endpoint.marks if isinstance(mark, EndpointMark)]
        if any(mark.hidden for mark in told) or not is_listed(endpoint.path, settings.routes):
            continue
        call = _read(endpoint)
        if any(answer.is_page for answer in call.answers):
            continue
        if call.sign_in and headers and headers.get(call.sign_in.header) != call.sign_in.template:
            name = call.sign_in.value
            name = _value_named(call.sign_in.header) if name in values else name
            values[name] = _clean({"name": name, "about": settings.sign_in, "secret": True})
            call.headers.put(call.sign_in.header, Shape("string", example=call.sign_in.template.replace(call.sign_in.value, name)))
            call.sign_in = None
        elif call.sign_in:
            headers[call.sign_in.header] = call.sign_in.template
            values[call.sign_in.value] = _clean({"name": call.sign_in.value, "about": settings.sign_in, "secret": True})
        listed.append(_endpoint(endpoint, told, call))
    return {
        **_clean({"name": settings.name, "about": settings.about, "servers": settings.servers}),
        "headers": headers,
        "values": list(values.values()),
        "endpoints": listed,
    }


def is_listed(path: str, patterns: list[str]) -> bool:
    path = path.lstrip("/")
    left_out = [pattern[1:] for pattern in patterns if pattern.startswith("!")]
    shown = [pattern for pattern in patterns if not pattern.startswith("!")]
    return _matches(path, shown) and not _matches(path, left_out)


def group_of(path: str) -> str:
    parts = [part for part in path.split("/") if part and "{" not in part and part != "api" and not (part[0] == "v" and part[1:].isdigit())]
    return capital(words(parts[0])) if parts else "Other"


def named_after(action: str, thing: str) -> str:
    names = {
        "list": f"List {plural(thing)}",
        "retrieve": f"Get {thing}",
        "create": f"Create {thing}",
        "update": f"Update {thing}",
        "partial_update": f"Change {thing}",
        "destroy": f"Delete {thing}",
    }
    return names.get(action) or capital(words(action))


def _matches(path: str, patterns: list[str]) -> bool:
    return any(fnmatchcase(path, pattern.lstrip("/")) for pattern in patterns)


def _read(endpoint: Endpoint) -> Call:
    try:
        return endpoint.read()
    except Exception:
        logger.exception("Could not read %s %s", endpoint.method, endpoint.path)
        return Call()


def _endpoint(endpoint: Endpoint, told: list[EndpointMark], call: Call) -> dict[str, Any]:
    group = next((mark.group for mark in told if mark.group), endpoint.group)
    thing = singular(words(group))
    _tell_inputs(endpoint, call)
    _tell_answers(endpoint.marks, call.answers)
    return _clean({
        "method": endpoint.method,
        "path": endpoint.path,
        "name": next((mark.name for mark in told if mark.name), endpoint.name),
        "group": group,
        "about": next((mark.about for mark in told if mark.about), endpoint.about),
        "auth": call.sign_in is not None or None,
        "params": [*_params(call.path, "path"), *_params(call.query, "query"), *_params(call.headers, "header")],
        "body": _body(call, thing),
        "responses": _responses(call.answers, endpoint.marks, thing),
    })


def _tell_inputs(endpoint: Endpoint, call: Call) -> None:
    for mark in endpoint.marks:
        if not isinstance(mark, InputMark):
            continue
        on_url = endpoint.method in ("GET", "DELETE")
        call.body = call.body or (None if on_url or mark.where in ("path", "query", "header") else object_of({}))
        places = {"path": call.path, "query": call.query, "header": call.headers, "body": call.body}
        among = [places[mark.where]] if mark.where else list(places.values())
        found = next((shape for shape in (place.at(mark.name) for place in among if place) if shape), None)
        if found is None:
            among_new = places[mark.where or ("query" if on_url else "body")] or call.query
            among_new.put(mark.name, Shape(mark.type or "string", example=mark.example, options=mark.options or [], about=mark.about, optional=not mark.required))
            continue
        _describe(found, mark)
        found.options = mark.options or found.options
        found.optional = found.optional if mark.required is None else not mark.required


def _tell_answers(marks: list[Mark], answers: list[Answer]) -> None:
    for mark in marks:
        for answer in answers:
            if not isinstance(mark, AnswerFieldMark) or answer.status >= 300 or answer.shape is None:
                continue
            paths = [f"{start}{mark.name}" for start in ("", "[].", "results[].", "data.", "data[].")]
            found = next((shape for shape in map(answer.shape.at, paths) if shape), None)
            if found:
                _describe(found, mark)


def _describe(shape: Shape, mark: InputMark | AnswerFieldMark) -> None:
    shape.about = mark.about or shape.about
    shape.type = mark.type or shape.type
    shape.example = shape.example if mark.example is None else mark.example


def _params(shape: Shape, where: str) -> list[dict[str, Any]]:
    params = []
    for name, field_shape in (shape.fields or {}).items():
        example = field_shape.example_for(name)
        example = next(iter(example), None) if isinstance(example, list) else example
        options = field_shape.options or (field_shape.item.options if field_shape.item else [])
        params.append(_clean({
            "name": name,
            "in": where,
            "type": None if field_shape.type == "any" else field_shape.label(),
            "required": None if field_shape.optional else True,
            "about": field_shape.about,
            "example": example if isinstance(example, (str, int, float)) else None,
            "options": options,
        }))
    return params


def _body(call: Call, thing: str) -> dict[str, Any] | None:
    if call.body is None or call.body.type == "object" and not call.body.fields and not call.body.about:
        return None
    return _clean({
        "type": "multipart" if call.body.has("file") else call.body_type,
        "fields": call.body.rows(),
        "example": call.body.example_for(thing),
    })


def _responses(answers: list[Answer], marks: list[Mark], thing: str) -> list[dict[str, Any]]:
    responses: dict[int, dict[str, Any]] = {}
    for status in sorted({answer.status for answer in answers}):
        same = [answer for answer in answers if answer.status == status]
        best = next((answer.shape for answer in same if answer.shape and answer.shape.type != "any"), None)
        example = best.example_for(thing) if best else None
        texts = list(dict.fromkeys(text for text in map(_told_by, same) if text))
        shown = bool(texts) and json.dumps(texts[0]) in json.dumps(example)
        responses[status] = _clean({
            "status": status,
            "about": None if status >= 400 and len(texts) == 1 and shown else "\n".join(texts) or None,
            "fields": best.rows() if best and status < 400 else None,
            "example": example,
        })
    for mark in marks:
        if isinstance(mark, AnswerMark):
            told = _clean({"status": mark.status, "about": mark.about, "example": mark.example})
            responses[mark.status] = {**responses.get(mark.status, {}), **told}
    return [responses[status] for status in sorted(responses)]


def _value_named(header: str) -> str:
    first, *others = words(header.removeprefix("X-")).lower().split()
    return "".join([first, *map(capital, others)])


def _told_by(answer: Answer) -> str | None:
    return answer.about or (_message(answer.shape) if answer.shape and answer.status >= 400 else None)


def _message(shape: Shape) -> str | None:
    fields = shape.fields or {}
    for name, field_shape in fields.items():
        inner = _message(field_shape)
        if inner or isinstance(field_shape.example, str) and (name in MESSAGES or len(fields) == 1):
            return inner or field_shape.example
    return None


def _clean(values: dict[str, Any]) -> dict[str, Any]:
    return {name: value for name, value in values.items() if value is not None and value != []}
