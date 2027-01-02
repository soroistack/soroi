from typing import Any


def found(document: dict[str, Any], method: str, path: str) -> dict[str, Any]:
    return next(endpoint for endpoint in document["endpoints"] if (endpoint["method"], endpoint["path"]) == (method, path))


def answer(endpoint: dict[str, Any], status: int) -> dict[str, Any]:
    return next(answer for answer in endpoint["responses"] if answer["status"] == status)


def rows(part: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {row.pop("name"): row for row in [dict(row) for row in part["fields"]]}
