from __future__ import annotations

import re
from collections.abc import Collection
from dataclasses import dataclass, field, replace
from typing import Any

from soroi_apis.example import example_of
from soroi_apis.naming import singular

PATH_PARTS = re.compile(r"\[\]|[^.\[\]]+")


@dataclass
class Shape:
    type: str = "any"
    nullable: bool = False
    fields: dict[str, Shape] | None = None
    item: Shape | None = None
    example: Any = None
    options: list[Any] = field(default_factory=list)
    about: str | None = None
    optional: bool = False
    empty: bool = False

    def or_null(self, nullable: bool = True) -> Shape:
        return replace(self, nullable=True) if nullable else self

    def maybe(self) -> Shape:
        return replace(self, optional=True)

    def merged(self, other: Shape) -> Shape:
        if self.type in ("any", "null"):
            return other.or_null(self.type == "null" or self.nullable)
        both = replace(self, nullable=self.nullable or other.nullable or other.type == "null")
        if both.item is None or both.item.type == "any":
            both.item = other.item or both.item
        if self.fields is None or other.fields is None:
            return both
        both.fields = {
            name: self.fields[name].merged(other.fields[name])
            if name in self.fields and name in other.fields
            else (self.fields.get(name) or other.fields[name]).maybe()
            for name in {**self.fields, **other.fields}
        }
        return both

    def retyped(self, old: str, new: str, example: Any = None) -> Shape:
        changed = {"type": new, "example": example if self.example is None else self.example} if self.type == old else {}
        fields = {name: shape.retyped(old, new, example) for name, shape in self.fields.items()} if self.fields is not None else None
        return replace(self, fields=fields, item=self.item.retyped(old, new, example) if self.item else None, **changed)

    def at(self, path: str) -> Shape | None:
        place: Shape | None = self
        for part in PATH_PARTS.findall(path):
            if place is None:
                return None
            place = place.item if part == "[]" else (place.fields or {}).get(part)
        return place

    def put(self, path: str, shape: Shape) -> None:
        *parents, last = PATH_PARTS.findall(path)
        place = self
        for part in parents:
            place = place._opened(part)
        old = place._opened(last)
        shape = replace(shape, fields=shape.fields or old.fields, item=shape.item or old.item)
        if old.type in ("array", "object") and shape.type in ("any", "string"):
            shape = replace(shape, type=old.type, example=None)
        if last == "[]":
            place.item = replace(shape, optional=False)
        else:
            (place.fields or {})[last] = shape

    def example_for(self, name: str, parent: str = "", beside: Collection[str] = ()) -> Any:
        if self.example is not None:
            return self.example
        if self.empty or self.type == "null":
            return None
        if self.fields is not None:
            return {key: shape.example_for(key, name, self.fields.keys()) for key, shape in self.fields.items()}
        if self.item is not None:
            item = self.item.example_for(singular(name), parent)
            return [] if item is None else [item]
        if self.type in ("array", "object"):
            return [] if self.type == "array" else {}
        return self.options[0] if self.options else example_of(self.type, name, parent, beside)

    def label(self) -> str:
        inner = self.item.type if self.type == "array" and self.item else "any"
        text = (self.type if inner == "any" else f"array of {inner}").replace("decimal", "string")
        return f"{text} or null" if self.nullable and text != "null" else text

    def rows(self, prefix: str = "") -> list[dict[str, Any]]:
        if self.item is not None:
            return self.item.rows(f"{prefix}[]")
        rows = []
        for key, shape in (self.fields or {}).items():
            name = f"{prefix}.{key}" if prefix else key
            row = {
                "name": name,
                "type": None if shape.type == "any" else shape.label(),
                "required": None if shape.optional else True,
                "about": shape.about,
                "options": shape.options or None,
            }
            rows.append({part: value for part, value in row.items() if value is not None})
            rows.extend(shape.rows(name))
        return rows

    def has(self, type_name: str) -> bool:
        inner = [*(self.fields or {}).values(), *([self.item] if self.item else [])]
        return self.type == type_name or any(shape.has(type_name) for shape in inner)

    def _opened(self, part: str) -> Shape:
        if part == "[]":
            self.type = "array"
            self.item = self.item or Shape()
            return self.item
        self.type = "object"
        self.fields = self.fields if self.fields is not None else {}
        return self.fields.setdefault(part, Shape())


def object_of(fields: dict[str, Shape]) -> Shape:
    return Shape("object", fields=fields)


def list_of(item: Shape | None) -> Shape:
    return Shape("array", item=item)


@dataclass
class Answer:
    status: int
    shape: Shape | None = None
    about: str | None = None
    is_page: bool = False
