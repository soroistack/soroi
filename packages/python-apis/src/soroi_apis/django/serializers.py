from __future__ import annotations

from dataclasses import replace
from typing import Any

from django.db import models
from rest_framework import serializers
from rest_framework.fields import empty
from rest_framework.settings import api_settings

from soroi_apis.django.fields import EXAMPLES, TYPES, field_named, options_of, ruled, usual_value, value_shape
from soroi_apis.example import json_ready
from soroi_apis.limits import with_default
from soroi_apis.scope import Known, Reader, Scope, scope_of
from soroi_apis.shape import Shape, list_of, object_of
from soroi_apis.source import field_docs, is_own
from soroi_apis.type_shape import hints_of
from soroi_apis.values import data, member, of_kind, returned

PASSWORDS = ("password", "secret")


def serializer_shape(serializer: Any, output: bool, reader: Reader, context: dict[str, Any] | None = None, partial: bool = False) -> Shape:
    if isinstance(serializer, type):
        serializer = serializer(context=context or {})
    if isinstance(serializer, serializers.ListSerializer):
        return list_of(serializer_shape(serializer.child, output, reader))
    fields = _fields_of(serializer)
    if fields is None:
        return _written_by_hand(serializer, reader) if output else Shape("object")
    cls = type(serializer)
    docs = field_docs(cls)
    shapes = {}
    for name, field in fields.items():
        if isinstance(field, serializers.HiddenField) or (field.write_only if output else field.read_only):
            continue
        shape = _shape(field, name, output, cls, reader)
        text = str(field.help_text) if field.help_text else docs.get(name) or shape.about
        shape = replace(shape, about=" ".join(part for part in (text, shape.about if shape.about != text else None) if part) or None)
        shapes[name] = shape if output else replace(shape, optional=partial or not field.required)
    return object_of(shapes)


def model_of_serializer(cls: type) -> type[models.Model] | None:
    return getattr(getattr(cls, "Meta", None), "model", None)


def _fields_of(serializer: Any) -> dict[str, Any] | None:
    try:
        return dict(serializer.fields)
    except AttributeError:
        return None
    except Exception:
        return dict(serializer._declared_fields)


def _written_by_hand(serializer: Any, reader: Reader) -> Shape:
    function = type(serializer).to_representation
    scope = scope_of(function, reader, _first_two(function, type(serializer))) if is_own(function) else None
    return data(returned(scope)) if scope else Shape()


def _first_two(function: Any, cls: type) -> dict[str, Known]:
    names = function.__code__.co_varnames[:2]
    return dict(zip(names, (Known(kind=cls), Known(kind=model_of_serializer(cls)))))


def _shape(field: Any, name: str, output: bool, cls: type, reader: Reader) -> Shape:
    shape = _inner(field, name, output, cls, reader)
    shape = replace(shape, nullable=bool(field.allow_null) or output and shape.nullable)
    if output:
        return shape
    shape = ruled(shape, field, name)
    default = field.default
    model = model_of_serializer(cls)
    if default is empty and model and not field.required:
        column = field_named(model, field.source or name)
        default = usual_value(column) if isinstance(column, models.Field) else empty
    return shape if default is empty or callable(default) else with_default(shape, default)


def _inner(field: Any, name: str, output: bool, cls: type, reader: Reader) -> Shape:
    if isinstance(field, serializers.BaseSerializer):
        return serializer_shape(field, output, reader)
    if isinstance(field, serializers.ManyRelatedField):
        return list_of(_related(field.child_relation, name, cls))
    if isinstance(field, serializers.RelatedField):
        return _related(field, name, cls)
    if isinstance(field, serializers.ListField):
        return list_of(_inner(field.child, name, output, cls, reader))
    if isinstance(field, serializers.SerializerMethodField):
        function = getattr(cls, field.method_name or f"get_{name}", None)
        scope = scope_of(function, reader, _first_two(function, cls)) if function and is_own(function) else None
        return data(_result(function, scope)) if scope else Shape()
    if isinstance(field, serializers.MultipleChoiceField):
        return list_of(options_of(field, Shape("string")))
    if isinstance(field, serializers.ModelField):
        return value_shape(field.model_field)
    if isinstance(field, serializers.ReadOnlyField):
        return _of_model(field, name, cls, reader)
    if isinstance(field, serializers.FileField) and output:
        return Shape("url", example="https://shop.example.com/media/photo.jpg")
    if isinstance(field, serializers.DecimalField) and output:
        return Shape("string", example="42.50") if getattr(field, "coerce_to_string", api_settings.COERCE_DECIMAL_TO_STRING) else Shape("number")
    shape = options_of(field, _type(field))
    if output and isinstance(field, serializers.CharField) and field.read_only and type(field) is serializers.CharField:
        typed = _of_model(field, name, cls, reader)
        return typed if typed.type == "string" and typed.options else shape
    return replace(shape, example="{password}") if name in PASSWORDS and not output else shape


def _result(function: Any, scope: Scope) -> Known:
    typed = of_kind(hints_of(function).get("return"))
    return typed if typed.is_known and typed.kind not in (dict, list) else returned(scope)


def _type(field: Any) -> Shape:
    names = [cls.__name__ for cls in type(field).__mro__]
    shape_type = next((TYPES[each] for each in names if each in TYPES), "string" if "CharField" in names or any(each in EXAMPLES for each in names) else "any")
    return Shape(shape_type, example=next((EXAMPLES[each] for each in names if each in EXAMPLES), None))


def _of_model(field: Any, name: str, cls: type, reader: Reader) -> Shape:
    model = model_of_serializer(cls)
    found = Known(kind=model) if model else Known()
    for part in (field.source or name).split("."):
        found = reader.attribute(found, part) or member(found, part, reader)
        found = _called(found, reader)
    return replace(data(found), about=None) if found.is_known else Shape()


def _called(found: Known, reader: Reader) -> Known:
    scope = scope_of(found.value, reader, {next(iter(found.value.__code__.co_varnames), ""): found.owner}) if is_own(found.value) and found.owner else None
    return _result(found.value, scope) if scope else found


def _related(field: Any, name: str, cls: type) -> Shape:
    if isinstance(field, serializers.HyperlinkedRelatedField):
        return Shape("url")
    if isinstance(field, serializers.StringRelatedField):
        return Shape("string")
    queryset = getattr(field, "queryset", None)
    model = queryset.model if queryset is not None else None
    if model is None:
        column = field_named(model_of_serializer(cls), (field.source or name).removesuffix("_id")) if model_of_serializer(cls) else None
        model = getattr(column, "related_model", None)
    if model is None:
        return Shape("integer")
    target = field_named(model, field.slug_field) if isinstance(field, serializers.SlugRelatedField) else model._meta.pk
    shape = replace(value_shape(target), about=None, nullable=False)
    return replace(shape, example=json_ready(shape.example))
