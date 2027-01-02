from __future__ import annotations

from typing import Any

from soroi_apis.scope import Known
from soroi_apis.shape import Shape

REFUSED_INPUT = "An input is missing or wrong. The answer names each one."

WRONG_TYPES = {
    "integer": ("int_parsing", "Input should be a valid integer, unable to parse string as an integer"),
    "number": ("float_parsing", "Input should be a valid number, unable to parse string as a number"),
}


def missing(*place: str) -> dict[str, Any]:
    return {"type": "missing", "loc": list(place), "msg": "Field required", "input": {}}


def wrong_type(type_name: str, *place: str) -> dict[str, Any]:
    kind, message = WRONG_TYPES[type_name]
    return {"type": kind, "loc": list(place), "msg": message, "input": "abc"}


def problems_of(error: Known, name: str) -> Known | None:
    if name != "errors" or not isinstance(error.kind, type) or not error.kind.__module__.startswith("pydantic"):
        return None
    return Known(shape=Shape("array", example=[missing("name")]))
