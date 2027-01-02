from __future__ import annotations

import dataclasses
import types
from collections.abc import Collection, Iterable, Mapping
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from enum import Enum
from typing import Annotated, Any, ForwardRef, Literal, NewType, TypeVar, Union, get_args, get_origin, get_type_hints, is_typeddict
from uuid import UUID

from soroi_apis.example import json_ready
from soroi_apis.limits import limited, limits_of, sentences, with_default
from soroi_apis.shape import Shape, list_of, object_of
from soroi_apis.source import field_docs

WRAPPERS = {"Required", "NotRequired", "ReadOnly", "Final", "ClassVar", "InitVar", "Mapped"}

PYDANTIC_TYPES = {"EmailStr": "email", "NameEmail": "email", "AnyUrl": "url", "_BaseUrl": "url"}

FILE_TYPES = {"UploadFile", "FileStorage", "UploadedFile"}

SECRET_TYPES = {"SecretStr", "SecretBytes", "Secret"}


def shape_of(annotation: Any, output: bool = False, inside: tuple[type, ...] = ()) -> Shape:
    if annotation is None or annotation is type(None):
        return Shape("null")
    if isinstance(annotation, (str, ForwardRef)):
        return Shape()
    if isinstance(annotation, NewType):
        return shape_of(annotation.__supertype__, output, inside)
    if isinstance(annotation, TypeVar):
        return shape_of(annotation.__bound__, output, inside) if annotation.__bound__ else Shape()
    origin, args = get_origin(annotation), get_args(annotation)
    if hasattr(origin or annotation, "__value__"):
        return shape_of(annotation.__value__, output, inside)
    if origin is Annotated:
        return refined(shape_of(args[0], output, inside), args[1:])
    if origin is Literal:
        return literal(args)
    if origin in (Union, types.UnionType):
        return _either([shape_of(arg, output, inside) for arg in args])
    if origin is not None and _name(origin) in WRAPPERS:
        return shape_of(args[0], output, inside)
    base = origin or annotation
    return _class_shape(base, args, output, inside) if isinstance(base, type) else Shape()


def literal(values: Iterable[Any]) -> Shape:
    options = [json_ready(value) for value in values]
    kind = {bool: "boolean", int: "integer", float: "number"}.get(type(next(iter(options), "")), "string")
    return Shape(kind, options=[option for option in options if option is not None], nullable=None in options)


def refined(shape: Shape, rules: Iterable[Any], name: str = "") -> Shape:
    for rule in rules:
        text = getattr(rule, "description", None) or getattr(rule, "documentation", None)
        shape = dataclasses.replace(shape, about=text) if isinstance(text, str) else shape
        examples = getattr(rule, "examples", None)
        shape = dataclasses.replace(shape, example=json_ready(examples[0])) if isinstance(examples, list) and examples else shape
        shape = limited(shape, limits_of([rule, *getattr(rule, "metadata", [])]), name)
    return shape


def field_shape(field: Any, name: str, output: bool = False, inside: tuple[type, ...] = ()) -> Shape:
    shape = refined(shape_of(field.annotation, output, inside), [field], name)
    if output:
        return shape
    shape = dataclasses.replace(shape, optional=not field.is_required())
    return shape if field.is_required() or field.default_factory or is_secret(field.annotation) else with_default(shape, field.default)


def field_name(field: Any, name: str, output: bool) -> str:
    alias = field.serialization_alias if output else field.validation_alias
    first = next((choice for choice in getattr(alias, "choices", [alias]) if isinstance(choice, str)), None)
    return first or field.alias or name


def is_secret(annotation: Any) -> bool:
    names = {part.__name__ for cls in (annotation, get_origin(annotation)) if isinstance(cls, type) for part in cls.__mro__}
    return bool(names & SECRET_TYPES) or any(is_secret(arg) for arg in get_args(annotation))


def hints_of(target: Any) -> dict[str, Any]:
    try:
        return get_type_hints(target, include_extras=True)
    except (NameError, TypeError, AttributeError):
        return {}


def _class_shape(cls: type, args: tuple[Any, ...], output: bool, inside: tuple[type, ...]) -> Shape:
    names = {part.__name__ for part in cls.__mro__}
    if issubclass(cls, Enum):
        return literal(member.value for member in cls)
    known = next((PYDANTIC_TYPES[name] for name in names if name in PYDANTIC_TYPES), None)
    if known or names & FILE_TYPES:
        return Shape(known or "file")
    if names & SECRET_TYPES:
        return Shape("string", example="{password}")
    if is_typeddict(cls) or hasattr(cls, "__pydantic_fields__") or dataclasses.is_dataclass(cls):
        return Shape("object") if cls in inside else _fields_shape(cls, output, (*inside, cls))
    for base, shape in _simple(output):
        if issubclass(cls, base):
            return shape
    if issubclass(cls, Mapping):
        return Shape("object")
    if issubclass(cls, (Collection, Iterable)):
        return list_of(shape_of(args[0], output, inside) if args else None)
    return Shape() if cls is object else Shape("object")


def _simple(output: bool) -> list[tuple[type | tuple[type, ...], Shape]]:
    return [
        (bool, Shape("boolean")),
        (int, Shape("integer")),
        (float, Shape("number")),
        (Decimal, Shape("decimal" if output else "number")),
        (datetime, Shape("date and time")),
        (date, Shape("date")),
        (time, Shape("string", example="09:30:00")),
        (timedelta, Shape("string", example="PT30M")),
        (UUID, Shape("uuid")),
        ((str, bytes), Shape("string")),
    ]


def _fields_shape(cls: type, output: bool, inside: tuple[type, ...]) -> Shape:
    docs = field_docs(cls)
    if hasattr(cls, "__pydantic_fields__"):
        return _pydantic_shape(cls, docs, output, inside)
    if dataclasses.is_dataclass(cls):
        return _dataclass_shape(cls, docs, output, inside)
    fields = {}
    for name, hint in hints_of(cls).items():
        shape = dataclasses.replace(shape_of(hint, output, inside), optional=name not in cls.__required_keys__)
        fields[name] = _told(shape, docs.get(name))
    return object_of(fields)


def _pydantic_shape(cls: Any, docs: dict[str, str], output: bool, inside: tuple[type, ...]) -> Shape:
    fields = cls.__pydantic_fields__
    if getattr(cls, "__pydantic_root_model__", False):
        return field_shape(fields["root"], "root", output, inside)
    shape = object_of({
        field_name(field, name, output): _told(field_shape(field, name, output, inside), None if field.description else docs.get(name))
        for name, field in fields.items()
        if not (output and (field.exclude or is_secret(field.annotation)))
    })
    if output:
        for name, field in getattr(cls, "__pydantic_computed_fields__", {}).items():
            shape.fields[field.alias or name] = dataclasses.replace(shape_of(field.return_type, output, inside), about=field.description)
        shape = shape.retyped("decimal", "string", "42.50")
    extra = getattr(cls, "model_config", {}).get("json_schema_extra")
    if isinstance(extra, dict) and not output:
        shape.example = json_ready(extra.get("example") or next(iter(extra.get("examples") or []), None))
    return shape


def _dataclass_shape(cls: Any, docs: dict[str, str], output: bool, inside: tuple[type, ...]) -> Shape:
    hints = hints_of(cls)
    fields = {}
    for field in dataclasses.fields(cls):
        shape = shape_of(hints.get(field.name, field.type), output, inside)
        needed = field.default is dataclasses.MISSING and field.default_factory is dataclasses.MISSING
        if not output:
            shape = dataclasses.replace(shape, optional=not needed)
            shape = shape if field.default is dataclasses.MISSING else with_default(shape, field.default)
        fields[field.name] = _told(shape, docs.get(field.name))
    return object_of(fields)


def _told(shape: Shape, text: str | None) -> Shape:
    return dataclasses.replace(shape, about=sentences(text, shape.about)) if text else shape


def _either(shapes: list[Shape]) -> Shape:
    nullable = any(shape.type == "null" or shape.nullable for shape in shapes)
    first, *others = [shape for shape in shapes if shape.type != "null"]
    for other in others:
        if first.options and other.options and first.type == other.type:
            first = dataclasses.replace(first, options=[*first.options, *other.options])
        elif first.fields is not None and other.fields is not None:
            first = first.merged(other)
    return first.or_null(nullable)


def _name(origin: Any) -> str:
    return getattr(origin, "__name__", None) or getattr(origin, "_name", "") or ""

