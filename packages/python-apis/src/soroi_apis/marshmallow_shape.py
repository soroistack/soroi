from __future__ import annotations

import ast
from dataclasses import replace
from typing import Any

from soroi_apis.example import json_ready
from soroi_apis.limits import limited, limits_of, sentences, with_default
from soroi_apis.scope import Known, Scope
from soroi_apis.shape import Shape, list_of, object_of
from soroi_apis.source import field_docs
from soroi_apis.type_shape import literal
from soroi_apis.values import argument

TYPES = {
    "Integer": "integer",
    "Float": "number",
    "Decimal": "number",
    "Boolean": "boolean",
    "DateTime": "date and time",
    "Date": "date",
    "Email": "email",
    "Url": "url",
    "UUID": "uuid",
    "String": "string",
    "Time": "string",
    "Dict": "object",
    "Mapping": "object",
}

WRITTEN_DATES = {"date": "2027-01-14", "date and time": "2027-01-14T09:30:00+00:00"}

MISSING = "Missing data for required field."


def is_schema(found: Known | None) -> bool:
    return found is not None and isinstance(found.kind, type) and any(
        cls.__name__ == "Schema" and cls.__module__.startswith("marshmallow") for cls in found.kind.__mro__
    )


def loaded(call: ast.Call, func: Known, scope: Scope) -> Shape | None:
    if not is_schema(func.owner) or getattr(func.value, "__name__", "") not in ("load", "loads", "validate"):
        return None
    return _whole(call, func.owner, scope, False)


def made_by_schema(call: ast.Call, func: Known, scope: Scope) -> Known | None:
    name = getattr(func.value, "__name__", "")
    if not is_schema(func.owner) or name not in ("dump", "dumps", "load", "loads"):
        return None
    return Known(shape=_whole(call, func.owner, scope, name.startswith("dump")))


def marshmallow_problems(error: Known, name: str, needed: str) -> Known | None:
    if name not in ("messages", "normalized_messages") or not isinstance(error.kind, type) or not error.kind.__module__.startswith("marshmallow"):
        return None
    return Known(shape=Shape("object", example={needed: [MISSING]}))


def _whole(call: ast.Call, schema: Known, scope: Scope, output: bool) -> Shape:
    made = {keyword.arg: argument(schema.built[0], schema.built[1], 99, keyword.arg).value for keyword in schema.built[0].keywords} if schema.built else {}
    many = argument(call, scope, 1, "many").value is True or made.get("many") is True or getattr(schema.live, "many", False)
    fields = schema.live.fields if schema.live is not None else schema.kind._declared_fields
    shape = _fields(schema.kind, fields, output, (), bool(made.get("partial") or argument(call, scope, 9, "partial").value))
    return list_of(shape) if many else shape


def _fields(cls: type, fields: dict[str, Any], output: bool, inside: tuple[type, ...], partial: bool = False) -> Shape:
    docs = field_docs(cls)
    shapes = {}
    for name, field in fields.items():
        if field.load_only if output else field.dump_only:
            continue
        shape = _field(field, name, output, (*inside, cls))
        text = field.metadata.get("description") or docs.get(name)
        shape = replace(shape, about=sentences(text, shape.about), nullable=bool(field.allow_none))
        shapes[field.data_key or name] = shape if output else replace(shape, optional=partial or not field.required)
    return object_of(shapes)


def _field(field: Any, name: str, output: bool, inside: tuple[type, ...]) -> Shape:
    names = [cls.__name__ for cls in type(field).__mro__]
    if "Nested" in names:
        return _nested(field, output, inside)
    if "Enum" in names:
        shape = literal(getattr(member, "value" if field.by_value else "name") for member in field.enum)
    elif "List" in names:
        shape = list_of(_field(field.inner, name, output, inside))
    else:
        shape = Shape(next((TYPES[each] for each in names if each in TYPES), "any"))
        if output and "Decimal" in names:
            shape = Shape("string", example="42.50") if field.as_string else Shape("number")
        shape = replace(shape, example=WRITTEN_DATES.get(shape.type, shape.example)) if output else shape
    return _of_choices(shape, field) if output else _ruled(_of_choices(shape, field), field, name)


def _nested(field: Any, output: bool, inside: tuple[type, ...]) -> Shape:
    schema = field.schema
    if type(schema) in inside:
        return Shape("array" if schema.many else "object")
    shape = _fields(type(schema), schema.fields, output, inside)
    return list_of(shape) if schema.many else shape


def _of_choices(shape: Shape, field: Any) -> Shape:
    choices = next((rule.choices for rule in field.validators if type(rule).__name__ == "OneOf"), None)
    return replace(shape, options=[json_ready(choice) for choice in choices]) if choices else shape


def _ruled(shape: Shape, field: Any, name: str) -> Shape:
    for rule in field.validators:
        kind = type(rule).__name__
        if kind in ("Range", "Length"):
            shape = limited(shape, _limits(rule, kind), name)
        if kind == "Regexp":
            shape = limited(shape, limits_of([_Rule(pattern=rule.regex)]), name)
    example = field.metadata.get("example")
    shape = shape if example is None else replace(shape, example=json_ready(example))
    return shape if callable(field.load_default) else with_default(shape, field.load_default)


class _Rule:
    def __init__(self, **limits: Any) -> None:
        self.__dict__.update(limits)


def _limits(rule: Any, kind: str) -> Any:
    if kind == "Length":
        return limits_of([_Rule(min_length=rule.equal or rule.min, max_length=rule.equal or rule.max)])
    low, high = ("ge" if rule.min_inclusive else "gt"), ("le" if rule.max_inclusive else "lt")
    return limits_of([_Rule(**{low: rule.min, high: rule.max})])
