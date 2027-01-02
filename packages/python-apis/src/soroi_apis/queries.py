from __future__ import annotations

from dataclasses import replace

from soroi_apis.scope import Known

MANY = {
    "all", "filter", "filter_by", "where", "order_by", "limit", "offset", "unique", "scalars", "execute", "options",
    "join", "outerjoin", "exclude", "select_related", "prefetch_related", "distinct", "fetchall", "paginate_queryset", "filter_queryset",
}

ONE = {"one", "scalar_one", "last", "latest", "earliest", "first_or_404", "one_or_404", "create", "get"}

ONE_OR_NONE = {"first", "one_or_none", "scalar", "scalar_one_or_none"}

BY_MODEL = {"get": True, "get_one": False, "get_or_404": False, "get_object_or_404": False}


def queried(name: str, on: Known, arguments: list[Known]) -> Known | None:
    first = arguments[0] if arguments else Known()
    model = first.value if isinstance(first.value, type) else None
    if model and name in ("select", "query"):
        return Known(item=Known(kind=model))
    if model and name in BY_MODEL:
        return Known(kind=model, nullable=BY_MODEL[name])
    rows = on if on.item else first
    if not rows.item:
        return None
    if name == "paginate":
        numbers = {part: Known(kind=int) for part in ("total", "pages", "page", "per_page", "prev_num", "next_num")}
        return Known(attributes={"items": Known(item=rows.item), "has_next": Known(kind=bool), "has_prev": Known(kind=bool), **numbers})
    if name in MANY:
        return Known(item=rows.item)
    if name in ONE or name in BY_MODEL:
        return rows.item
    return replace(rows.item, nullable=True) if name in ONE_OR_NONE else None
