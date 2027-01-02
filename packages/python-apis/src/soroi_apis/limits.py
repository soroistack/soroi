from __future__ import annotations

import re
from collections.abc import Iterable
from dataclasses import dataclass, replace
from typing import Any

from soroi_apis.example import example_of, json_ready
from soroi_apis.shape import Shape

UNITS = {"integer": "", "number": "", "array": " items"}


@dataclass
class Limits:
    ge: Any = None
    gt: Any = None
    le: Any = None
    lt: Any = None
    min_length: int | None = None
    max_length: int | None = None
    multiple_of: Any = None
    pattern: Any = None


def limits_of(rules: Iterable[Any]) -> Limits:
    limits = Limits()
    for rule in rules:
        for name in vars(limits):
            found = getattr(rule, name, None)
            if found is not None and not callable(found):
                setattr(limits, name, found)
    return limits


def limited(shape: Shape, limits: Limits, name: str = "") -> Shape:
    notes = _notes(shape, limits)
    example = shape.example
    if shape.type in ("integer", "number") and not shape.options and example is None and notes:
        example = _inside(example_of(shape.type, name), limits)
    if shape.type == "string" and limits.max_length and not shape.options and example is None:
        word = example_of("string", name)
        example = word[: limits.max_length].strip() if len(word) > limits.max_length else None
    only_word = re.fullmatch(r"\^?([\w-]+)\$", str(getattr(limits.pattern, "pattern", limits.pattern or "")))
    example = only_word[1] if only_word and example is None else example
    return replace(shape, example=example, about=sentences(shape.about, *notes))


def with_default(shape: Shape, default: Any) -> Shape:
    value = json_ready(default)
    if value is None or value == "" or isinstance(value, (dict, list)):
        return shape
    text = str(value).lower() if isinstance(value, bool) else str(value)
    example = value if shape.example is None else shape.example
    return replace(shape, example=example, about=sentences(shape.about, f"Default: {text}."))


def sentences(*parts: str | None) -> str | None:
    return " ".join(part for part in parts if part) or None


def _notes(shape: Shape, limits: Limits) -> list[str]:
    counted = shape.type not in ("integer", "number")
    unit = UNITS.get(shape.type, " characters")
    low = limits.min_length if counted else limits.ge
    high = limits.max_length if counted else limits.le
    notes = []
    if low is not None and low == high:
        notes.append(f"Exactly {low}{unit[:-1] if low == 1 else unit}.")
    elif low is not None and high is not None:
        notes.append(f"Between {low} and {high}{unit}.")
    elif low is not None and not (counted and low == 0):
        notes.append(f"At least {low}{unit[:-1] if low == 1 else unit}.")
    elif high is not None:
        notes.append(f"Up to {high}{unit[:-1] if high == 1 else unit}.")
    if limits.gt is not None:
        notes.append(f"More than {limits.gt}.")
    if limits.lt is not None:
        notes.append(f"Less than {limits.lt}.")
    if limits.multiple_of is not None:
        notes.append(f"In steps of {limits.multiple_of}.")
    if limits.pattern is not None:
        notes.append(f"Matches the pattern `{getattr(limits.pattern, 'pattern', limits.pattern)}`.")
    return notes


def _inside(example: float, limits: Limits) -> float:
    step = 1 if isinstance(example, int) else 0.5
    highest = [float(value) for value in (limits.le, None if limits.lt is None else limits.lt - step) if value is not None]
    lowest = [float(value) for value in (limits.ge, None if limits.gt is None else limits.gt + step) if value is not None]
    inside = max([min([example, *highest]), *lowest])
    return int(inside) if isinstance(example, int) else inside
