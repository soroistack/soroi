from __future__ import annotations

from dataclasses import replace
from typing import Any

from django.db import models
from django.db.models.fields import NOT_PROVIDED

from soroi_apis.example import json_ready
from soroi_apis.limits import limited, limits_of
from soroi_apis.scope import Known
from soroi_apis.shape import Shape, list_of, object_of
from soroi_apis.type_shape import literal

DATABASE_MOST = 2**31 - 1

TYPES = {
    "BooleanField": "boolean",
    "NullBooleanField": "boolean",
    "IntegerField": "integer",
    "AutoField": "integer",
    "FloatField": "number",
    "DecimalField": "number",
    "DateTimeField": "date and time",
    "DateField": "date",
    "EmailField": "email",
    "URLField": "url",
    "UUIDField": "uuid",
    "FileField": "file",
    "ListField": "array",
    "JSONField": "any",
    "DictField": "object",
    "HStoreField": "object",
    "ArrayField": "array",
}

EXAMPLES = {"JSONField": {}, "DurationField": "00:30:00", "TimeField": "09:30:00", "IPAddressField": "192.0.2.14", "GenericIPAddressField": "192.0.2.14", "SlugField": "winter-tyres"}


def type_of(field: Any) -> Shape:
    names = [cls.__name__ for cls in type(field).__mro__]
    return Shape(next((TYPES[name] for name in names if name in TYPES), "string"), example=next((EXAMPLES[name] for name in names if name in EXAMPLES), None))


def options_of(field: Any, shape: Shape) -> Shape:
    if hasattr(field, "queryset"):
        return shape
    choices = getattr(field, "flatchoices", None)
    choices = list(getattr(field, "choices", None) or []) if choices is None else choices
    values = [choice[0] if isinstance(choice, (tuple, list)) else choice for choice in choices]
    values = [json_ready(value) for value in values if value not in ("", None)]
    return replace(shape, type=literal(values).type, options=values) if values else shape


class Limits:
    def __init__(self, field: Any, type_name: str) -> None:
        most = getattr(field, "max_value", None)
        self.ge, self.le = getattr(field, "min_value", None), most if most is None or most < DATABASE_MOST else None
        self.min_length = getattr(field, "min_length", None)
        self.max_length = None if type_name in ("email", "url", "file") else getattr(field, "max_length", None)
        self.pattern = next((rule.regex for rule in getattr(field, "validators", []) if type(rule).__name__ == "RegexValidator"), None)


def ruled(shape: Shape, field: Any, name: str) -> Shape:
    return shape if shape.options else limited(shape, limits_of([Limits(field, shape.type)]), name)


def model_of(known: Known) -> type[models.Model] | None:
    return known.kind if known.is_a(models.Model) else None


def field_named(model: type[models.Model], name: str) -> Any:
    options = model._meta
    if name == "pk":
        return options.pk
    return next((field for field in options.get_fields() if name in (field.name, getattr(field, "attname", None), _reverse_name(field))), None)


def model_field(on: Known, name: str) -> Known | None:
    model = model_of(on)
    field = field_named(model, name) if model else None
    if field is None:
        return None
    many = field.one_to_many or field.many_to_many
    if field.is_relation and (many or name != getattr(field, "attname", None)):
        row = Known(kind=field.related_model, nullable=bool(getattr(field, "null", False)))
        return Known(item=row) if many else row
    return Known(shape=value_shape(field))


def value_shape(field: Any) -> Shape:
    if field.is_relation:
        shape = value_shape(field.target_field) if getattr(field, "target_field", None) else Shape("integer")
    elif isinstance(field, models.DecimalField):
        shape = Shape("decimal")
    elif isinstance(field, models.FileField):
        shape = Shape("string", example="photos/winter-tyres.jpg")
    else:
        shape = options_of(field, type_of(field))
    if getattr(field, "base_field", None):
        shape = list_of(value_shape(field.base_field))
    return replace(shape, nullable=bool(getattr(field, "null", False)), about=str(getattr(field, "help_text", "")) or None)


def row_shape(model: type[models.Model], names: list[str]) -> Shape:
    fields = {}
    for name in names or [field.attname for field in model._meta.concrete_fields]:
        on: Known | None = Known(kind=model)
        for part in name.split("__"):
            on = model_field(on, part) if on else None
        fields[name] = on.shape if on and on.shape else value_shape(on.kind._meta.pk) if on and model_of(on) else Shape()
    return object_of(fields)


def form_shape(fields: dict[str, Any]) -> Shape:
    return object_of({name: form_field(field, name) for name, field in fields.items()})


def form_field(field: Any, name: str) -> Shape:
    shape = ruled(options_of(field, type_of(field)), field, name)
    queryset = getattr(field, "queryset", None)
    if queryset is not None:
        shape = replace(value_shape(queryset.model._meta.pk), about=None, nullable=False)
    about = str(field.help_text) if field.help_text else shape.about
    return replace(shape, about=about, optional=not field.required)


def usual_value(field: models.Field) -> Any:
    return None if field.default is NOT_PROVIDED or callable(field.default) else field.default


def _reverse_name(field: Any) -> str | None:
    return field.get_accessor_name() if field.auto_created and not field.concrete and field.is_relation else None
