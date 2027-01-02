from __future__ import annotations

import ast
from collections.abc import Iterable
from dataclasses import dataclass, field, replace
from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from soroi_apis.example import guess
from soroi_apis.limits import with_default
from soroi_apis.scope import UNKNOWN, Known, Place, Scope
from soroi_apis.shape import Shape, object_of
from soroi_apis.type_shape import shape_of
from soroi_apis.values import argument, known

SIMPLE_TYPES = (int, float, bool, str, Decimal, UUID, date, datetime)

LOADS = {"model_validate", "model_validate_json", "model_validate_strings", "parse_obj"}

USUAL_HEADERS = {"authorization", "accept", "content-type", "user-agent"}


@dataclass
class Inputs:
    query: Shape = field(default_factory=lambda: object_of({}))
    headers: Shape = field(default_factory=lambda: object_of({}))
    json: Shape = field(default_factory=lambda: object_of({}))
    form: Shape = field(default_factory=lambda: object_of({}))
    models: list[type] = field(default_factory=list)


def read_inputs(steps: Iterable[tuple[ast.AST, Scope]]) -> Inputs:
    inputs = Inputs()
    around: dict[int, ast.AST] = {}
    for node, scope in steps:
        around.update({id(child): node for child in ast.iter_child_nodes(node)})
        if isinstance(node, ast.Call):
            _load(inputs, node, scope)
        place = known(node, scope).place if isinstance(node, (ast.Subscript, ast.Call)) else None
        if place and place.path and not place.path.endswith("[]"):
            _put(inputs, place, _shape(node, around.get(id(node)), place, scope))
    return inputs


def _load(inputs: Inputs, call: ast.Call, scope: Scope) -> None:
    func = known(call.func, scope)
    shape = scope.reader.loads(call, func, scope) or _pydantic(call, func)
    values = [*call.args, *(keyword.value for keyword in call.keywords if keyword.arg in (None, "data", "obj"))]
    place = next((found.place for found in (known(value, scope) for value in values) if found.place), None)
    if shape is None or place is None:
        return
    inputs.models.append(func.owner.kind if func.owner and func.owner.kind else func.owner.value if func.owner else func.value)
    for name, inner in (shape.fields or {}).items():
        _put(inputs, place.deeper(name), inner)
    if shape.example is not None and not place.path:
        _among(inputs, place.where).example = shape.example


def _pydantic(call: ast.Call, func: Known) -> Shape | None:
    spread = any(keyword.arg is None for keyword in call.keywords)
    model = func.value if spread else func.owner.value if func.owner and getattr(func.value, "__name__", "") in LOADS else None
    return shape_of(model) if hasattr(model, "__pydantic_fields__") else None


def _put(inputs: Inputs, place: Place, shape: Shape) -> None:
    if place.where == "header" and place.path.lower() in USUAL_HEADERS:
        return
    among = _among(inputs, place.where)
    old = among.at(place.path)
    if old is None or old.type == "any":
        among.put(place.path, shape)
    elif old.optional and not shape.optional:
        old.optional = False


def _among(inputs: Inputs, where: str) -> Shape:
    return {"query": inputs.query, "header": inputs.headers, "json": inputs.json}.get(where, inputs.form)


def _shape(node: ast.Subscript | ast.Call, around: ast.AST | None, place: Place, scope: Scope) -> Shape:
    name = place.path.split(".")[-1]
    if place.where == "files":
        return Shape("file", optional=isinstance(node, ast.Call))
    kind, default, listed = _converted(around, scope), UNKNOWN, False
    if isinstance(node, ast.Call):
        kind = argument(node, scope, 2, "type").value or kind
        given = argument(node, scope, 1, "default")
        default = given.value
        if place.where == "json" and given.shape and given.shape.type in ("array", "object"):
            return Shape(given.shape.type, optional=True)
        listed = getattr(node.func, "attr", "") == "getlist"
    if kind not in SIMPLE_TYPES and default is not UNKNOWN and default is not None:
        kind = type(default)
    shape = shape_of(kind) if kind in SIMPLE_TYPES else Shape("any" if place.where == "json" else "string")
    if shape.type == "any":
        shape = replace(shape, example=guess(name))
    shape = Shape("array", item=shape) if listed else shape
    shape = replace(shape, optional=isinstance(node, ast.Call))
    return shape if default is UNKNOWN else with_default(shape, default)


def _converted(around: ast.AST | None, scope: Scope) -> Any:
    if isinstance(around, ast.Call) and around.args:
        func = known(around.func, scope)
        return func.owner.value if func.owner and getattr(func.value, "__name__", "") == "fromisoformat" else func.value
    if isinstance(around, ast.Compare):
        other = known(around.comparators[0], scope).value
        return type(other) if isinstance(other, (int, float)) else None
    return None
