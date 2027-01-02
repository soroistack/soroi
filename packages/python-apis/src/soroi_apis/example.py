from __future__ import annotations

import re
from collections.abc import Collection, Mapping
from datetime import date, datetime, time
from decimal import Decimal
from enum import Enum
from typing import Any
from uuid import UUID

from soroi_apis.naming import capital, singular, snake

WORDS = {
    "key": "5f0c6a52-0d5b-4f0e-9a51-6f1f2f6f0a11",
    "email": "mari.tamm@example.com",
    "phone": "+372 5550 1234",
    "first_name": "Mari",
    "last_name": "Tamm",
    "username": "maritamm",
    "company": "Tamm Tools OÜ",
    "company_name": "Tamm Tools OÜ",
    "contact_name": "Mari Tamm",
    "full_name": "Mari Tamm",
    "customer_name": "Mari Tamm",
    "country_code": "EE",
    "country": "Estonia",
    "city": "Tallinn",
    "postal_code": "10111",
    "zip": "10111",
    "address": "Pikk 12",
    "currency": "EUR",
    "locale": "en",
    "language": "en",
    "token": "{token}",
    "password": "{password}",
    "slug": "winter-tyres",
    "url": "https://example.com/winter-tyres",
    "link": "https://example.com/winter-tyres",
    "path": "https://example.com/winter-tyres",
    "image": "https://example.com/photo.jpg",
    "title": "Winter tyres",
    "description": "Set of four, used for one winter.",
    "message": "Call before the delivery.",
    "comment": "Call before the delivery.",
    "color": "green",
    "code": "AB-1042",
    "sku": "AB-1042",
    "number": "AB-1042",
    "reference": "PO-1042",
    "uuid": "5f0c6a52-0d5b-4f0e-9a51-6f1f2f6f0a11",
    "ulid": "01jgk3v9x8m2f7q4t6w0y5z1ab",
}

FIXED = {
    "boolean": True,
    "date": "2027-01-14",
    "date and time": "2027-01-14T09:30:00Z",
    "email": WORDS["email"],
    "uuid": WORDS["uuid"],
    "url": WORDS["url"],
    "file": "@photo.jpg",
    "decimal": "42.50",
}

COUNTED = ("id", "quantity", "count", "amount", "price", "total")

PEOPLE = re.compile(r"user|customer|person|author|contact|owner|member|employee|driver", re.IGNORECASE)


def example_of(type_name: str, name: str, parent: str = "", beside: Collection[str] = ()) -> Any:
    name = snake(name)
    if type_name == "integer":
        return _integer(name)
    if type_name == "number":
        return _number(name)
    if type_name == "any":
        return _integer(name) if name.endswith(COUNTED) else _word(name, parent, beside)
    return FIXED[type_name] if type_name in FIXED else _word(name, parent, beside)


def guess(name: str) -> Any:
    return example_of("integer" if name.endswith(COUNTED) else "string", name)


def json_ready(value: Any) -> Any:
    if isinstance(value, Enum):
        return json_ready(value.value)
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, (Decimal, UUID)):
        return str(value)
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    if isinstance(value, Mapping):
        return {str(json_ready(key)): json_ready(item) for key, item in value.items()}
    if isinstance(value, (list, tuple, set, frozenset)):
        return [json_ready(item) for item in value]
    return None


def _integer(name: str) -> int:
    if re.search(r"count|quantity|total", name):
        return 4
    if "year" in name:
        return 2027
    if name == "page":
        return 1
    if name in ("per_page", "page_size", "limit"):
        return 25
    return 24 if "percent" in name else 118


def _number(name: str) -> float:
    if re.search(r"percent|rate", name):
        return 24.0
    return 4 if re.search(r"count|quantity|stock", name) else 42.5


def _word(name: str, parent: str, beside: Collection[str]) -> str:
    if name == "name":
        if PEOPLE.search(parent) or {"email", "phone"} & set(beside):
            return "Mari Tamm"
        return capital(f"{singular(snake(parent)).replace('_', ' ')} name".strip())
    if name.endswith(("_at", "_on", "date")):
        return "2027-01-14"
    for part, example in WORDS.items():
        if name == part or name.endswith(f"_{part}"):
            return example
    for part, example in WORDS.items():
        if part in name:
            return example
    return capital(name.replace("_", " "))
