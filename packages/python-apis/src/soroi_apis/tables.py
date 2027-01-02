from __future__ import annotations

from soroi_apis.scope import Known


def column_of(on: Known, name: str) -> Known | None:
    mapper = getattr(on.kind, "__mapper__", None) if isinstance(on.kind, type) else None
    if mapper is None:
        return None
    if name in mapper.relationships:
        relation = mapper.relationships[name]
        row = Known(kind=relation.mapper.class_)
        return Known(item=row) if relation.uselist else row
    column = mapper.columns.get(name)
    if column is None:
        return None
    try:
        kind = column.type.python_type
    except NotImplementedError:
        return Known(nullable=column.nullable)
    return Known(kind=kind, nullable=column.nullable)
