from __future__ import annotations

import ast
import functools
import inspect
import re
import sys
import types
from collections.abc import Collection, Generator, Iterator, Mapping
from dataclasses import replace
from datetime import date, datetime
from decimal import Decimal
from enum import Enum
from importlib.util import resolve_name
from typing import Annotated, Any, Literal, TypeVar, Union, get_args, get_origin

from soroi_apis.example import guess
from soroi_apis.queries import queried
from soroi_apis.scope import UNKNOWN, Known, Position, Reader, Scope, Write, module_scope, position, scope_of
from soroi_apis.shape import Shape, list_of, object_of
from soroi_apis.source import is_own, written
from soroi_apis.type_shape import WRAPPERS, hints_of, shape_of

MAX_DEPTH = 60

SECRET_NAME = re.compile(r"secret|password|token$|dsn|api_?key|(^|_)key$", re.IGNORECASE)

SAMPLE_TIME = datetime(2027, 1, 14, 9, 30)

TEXT_METHODS = {"lower", "upper", "strip", "lstrip", "rstrip", "title", "capitalize", "replace", "join", "hex", "decode", "removeprefix", "removesuffix"}

FUNCTIONS = (types.FunctionType, types.BuiltinFunctionType, types.MethodType)


def known(expr: ast.expr, scope: Scope) -> Known:
    if id(expr) in scope.seen:
        return scope.seen[id(expr)]
    if scope.reader.depth > MAX_DEPTH:
        return Known()
    scope.reader.depth += 1
    try:
        found = _read(expr, scope)
    finally:
        scope.reader.depth -= 1
    scope.seen[id(expr)] = found
    return found


def data(found: Known) -> Shape:
    return _plain(found).or_null(found.nullable)


def text_of(found: Known) -> str | None:
    value = found.value if found.value is not UNKNOWN else found.shape.example if found.shape and not found.shape.fields else None
    value = value.value if isinstance(value, Enum) else value
    return str(value) if isinstance(value, (str, int, float)) and not isinstance(value, bool) else None


def status_of(found: Known) -> int | None:
    value = found.value.value if isinstance(found.value, Enum) else found.value
    return int(value) if isinstance(value, int) and 100 <= value < 600 else None


def of_kind(annotation: Any) -> Known:
    origin, args = get_origin(annotation), get_args(annotation)
    if annotation in (None, Any, inspect.Parameter.empty) or isinstance(annotation, (str, TypeVar)):
        return Known()
    if origin is Annotated:
        inner = of_kind(args[0])
        return inner if inner.item or inner.mapped or not _is_simple(inner.kind) else replace(inner, kind=annotation)
    if origin in (Union, types.UnionType):
        parts = [arg for arg in args if arg is not type(None)]
        return replace(of_kind(parts[0]) if len(parts) == 1 else Known(kind=annotation), nullable=len(parts) < len(args))
    if origin is not None and getattr(origin, "__name__", "") in WRAPPERS:
        return of_kind(args[0])
    if isinstance(origin, type) and args:
        if issubclass(origin, Mapping):
            return Known(kind=origin, mapped=of_kind(args[-1]))
        if issubclass(origin, tuple) and args[-1] is not Ellipsis:
            return Known(parts=tuple(of_kind(arg) for arg in args))
        if issubclass(origin, (Collection, Iterator, Generator)) or origin.__name__ in ("Iterable", "AsyncIterator", "AsyncIterable", "AsyncGenerator"):
            return Known(item=of_kind(args[0]))
    return Known(kind=annotation)


def returned(scope: Scope) -> Known:
    if isinstance(scope.function, ast.Lambda):
        return known(scope.function.body, scope)
    return either([known(node.value, scope) if node.value else Known(value=None) for node in scope.nodes if isinstance(node, ast.Return)])


def either(choices: list[Known]) -> Known:
    found = [choice for choice in choices if choice.is_known and choice.value is not None]
    nullable = any(choice.value is None for choice in choices)
    if not found:
        return Known(value=None) if nullable else Known()
    if len(found) > 1 and all(isinstance(choice.value, str) for choice in found):
        return Known(shape=Shape("string", options=list(dict.fromkeys(choice.value for choice in found))), nullable=nullable)
    shapes = [choice.shape for choice in found if choice.shape and choice.shape.fields is not None]
    if len(shapes) > 1 and len(shapes) == len(found):
        return Known(shape=functools.reduce(Shape.merged, shapes), nullable=nullable)
    return replace(found[0], nullable=nullable or found[0].nullable)


def entered(func: Known, call: ast.Call | None, scope: Scope) -> Scope | None:
    function = inspect.unwrap(func.value) if inspect.isfunction(func.value) else None
    if function is None or not is_own(function) or inspect.isgeneratorfunction(function):
        return None
    inner = scope_of(function, scope.reader)
    if inner is None:
        return None
    return replace(inner, given=bound(inner, func.owner, call, scope))


def bound(inner: Scope, owner: Known | None, call: ast.Call | None, scope: Scope) -> dict[str, Known]:
    arguments = inner.function.args
    names = [argument.arg for argument in (*arguments.posonlyargs, *arguments.args)]
    given = {}
    for name, default in zip(reversed(names), reversed(arguments.defaults)):
        given[name] = known(default, inner)
    for argument, default in zip(arguments.kwonlyargs, arguments.kw_defaults):
        if default:
            given[argument.arg] = known(default, inner)
    if owner and names:
        given[names.pop(0)] = owner
    for name, value in zip(names, call.args if call else ()):
        if isinstance(value, ast.Starred):
            break
        given[name] = known(value, scope)
    given.update({keyword.arg: known(keyword.value, scope) for keyword in (call.keywords if call else ()) if keyword.arg})
    return {name: value for name, value in given.items() if value.is_known}


def member(on: Known, name: str, reader: Reader) -> Known:
    if name in on.attributes:
        return on.attributes[name]
    if on.answer and name in ("data", "status_code"):
        return Known(shape=on.answer.shape) if name == "data" else Known(value=on.answer.status)
    if on.shape:
        if name == "value" and on.shape.options:
            return on
        field = (on.shape.fields or {}).get(name)
        return Known(shape=field) if field else Known()
    if isinstance(on.value, Enum):
        return Known(value=getattr(on.value, name)) if name in ("value", "name") else Known()
    if isinstance(on.value, types.ModuleType):
        return in_memory(getattr(on.value, name, UNKNOWN), on.value, name, reader)
    if isinstance(on.value, type):
        if name in ("query", "objects"):
            return Known(item=Known(kind=on.value))
        return _of_class(on.value, name, on, reader)
    return _of_instance(on, name, reader) if isinstance(on.kind, type) else Known()


def in_memory(thing: Any, owner: types.ModuleType | type, name: str, reader: Reader) -> Known:
    if thing is UNKNOWN:
        return Known()
    if isinstance(thing, (type, types.ModuleType, *FUNCTIONS)):
        return Known(value=thing)
    if (thing is None or isinstance(thing, (bool, int, float, Enum))) and not SECRET_NAME.search(name):
        return Known(value=thing)
    place = None if SECRET_NAME.search(name) else written(owner, name)
    found = _write_value(place[0], module_scope(place[1], reader)) if place else Known()
    return replace(found, live=thing) if found.is_known else Known(kind=type(thing), live=thing)


def argument(call: ast.Call, scope: Scope, index: int, *names: str) -> Known:
    for keyword in call.keywords:
        if keyword.arg in names:
            return known(keyword.value, scope)
    return known(call.args[index], scope) if len(call.args) > index and not isinstance(call.args[index], ast.Starred) else Known()


def _plain(found: Known) -> Shape:
    if found.place and found.kind:
        return shape_of(found.kind, output=True)
    if found.place:
        return Shape("any" if found.place.where == "json" else "string", example=guess(found.place.path.split(".")[-1]))
    if found.answer:
        return found.answer.shape or Shape()
    if found.shape:
        return found.shape
    if found.item:
        return list_of(data(found.item))
    if found.parts:
        return list_of(data(found.parts[0]))
    if found.value is not UNKNOWN:
        return _constant(found.value)
    return shape_of(found.kind, output=True) if found.kind is not None else Shape()


def _constant(value: Any) -> Shape:
    if value is None:
        return Shape("null")
    if isinstance(value, Enum):
        return replace(shape_of(type(value)), example=value.value)
    return replace(shape_of(type(value)), example=value) if isinstance(value, (bool, int, float, str)) else Shape()


def _read(expr: ast.expr, scope: Scope) -> Known:
    match expr:
        case ast.Constant():
            return Known(value=expr.value) if not isinstance(expr.value, bytes) else Known(kind=bytes)
        case ast.Name():
            return _variable(expr.id, position(expr), scope)
        case ast.Attribute():
            return _attribute(expr, scope)
        case ast.Call():
            return _call(expr, scope)
        case ast.Subscript():
            return _subscript(expr, scope)
        case ast.Dict():
            return _dict(expr, scope)
        case ast.Tuple():
            return Known(parts=tuple(known(part, scope) for part in expr.elts)) if expr.elts else Known(shape=Shape("array"))
        case ast.List() | ast.Set():
            parts = [known(part, scope) for part in expr.elts]
            return Known(item=either(parts)) if parts else Known(shape=Shape("array"))
        case ast.ListComp() | ast.SetComp() | ast.GeneratorExp():
            return Known(item=known(expr.elt, scope))
        case ast.DictComp():
            return Known(kind=dict, mapped=known(expr.value, scope))
        case ast.IfExp():
            return either([known(expr.body, scope), known(expr.orelse, scope)])
        case ast.BoolOp():
            values = [known(value, scope) for value in expr.values]
            return values[-1] if isinstance(expr.op, ast.And) else _first_or(values)
        case ast.JoinedStr():
            return _written_text("".join(_text_part(part, scope) for part in expr.values))
        case ast.BinOp():
            return _sum(expr, scope)
        case ast.UnaryOp():
            inner = known(expr.operand, scope)
            if isinstance(expr.op, ast.USub) and isinstance(inner.value, (int, float)):
                return Known(value=-inner.value)
            return Known(kind=bool) if isinstance(expr.op, ast.Not) else inner
        case ast.Compare():
            return Known(kind=bool)
        case ast.Await() | ast.Starred() | ast.NamedExpr():
            return known(expr.value, scope)
    return Known()


def _variable(name: str, at: Position, scope: Scope) -> Known:
    write = scope.found(name, at)
    if write:
        found = _written(write, scope)
    elif name in scope.given:
        found = scope.given[name]
    elif scope.source and name in inspect.signature(scope.source, follow_wrapped=False).parameters:
        found = of_kind(hints_of(scope.source).get(name))
    else:
        found = _global(name, scope)
    for change in scope.changes(name, at):
        found = _changed(found, change, scope)
    return found


def _global(name: str, scope: Scope) -> Known:
    return in_memory(scope.global_named(name), scope.module, name, scope.reader) if scope.module else Known()


def _written(write: Write, scope: Scope) -> Known:
    if write.how == "value":
        return known(write.value, scope)
    if write.how == "annotation":
        return _write_value(write.value, scope)
    if write.how == "item":
        return item_of(known(write.value, scope))
    if write.how == "import":
        source, name = write.value
        module = sys.modules.get(resolve_name(source, scope.names.get("__package__")))
        return in_memory(getattr(module, name, UNKNOWN), module, name, scope.reader) if module else Known()
    if write.how == "caught":
        caught = known(write.value, scope)
        first = caught.parts[0] if caught.parts else caught
        return Known(kind=first.value) if isinstance(first.value, type) else Known()
    how, value, index = write.value
    whole = item_of(known(value, scope)) if how == "item" else known(value, scope)
    return whole.parts[index] if index < len(whole.parts) else Known()


def _write_value(node: ast.Assign | ast.AnnAssign, scope: Scope) -> Known:
    typed = of_kind(annotation_of(node.annotation, scope)) if isinstance(node, ast.AnnAssign) else Known()
    return typed if node.value is None or not _is_vague(typed) else known(node.value, scope)


def annotation_of(expr: ast.expr, scope: Scope) -> Any:
    match expr:
        case ast.Name():
            found = scope.global_named(expr.id)
            return None if found is UNKNOWN else found
        case ast.Attribute():
            return getattr(annotation_of(expr.value, scope), expr.attr, None)
        case ast.Constant(value=str()):
            return annotation_of(ast.parse(expr.value, mode="eval").body, scope)
        case ast.Subscript():
            base = annotation_of(expr.value, scope)
            if base is Literal:
                return Literal[ast.literal_eval(expr.slice)]
            parts = expr.slice.elts if isinstance(expr.slice, ast.Tuple) else [expr.slice]
            arguments = tuple(annotation_of(part, scope) for part in parts)
            return base[arguments if len(arguments) > 1 else arguments[0]] if hasattr(base, "__class_getitem__") or hasattr(base, "__getitem__") else base
        case ast.BinOp(op=ast.BitOr()):
            return Union[annotation_of(expr.left, scope), annotation_of(expr.right, scope)]
    return None


def item_of(found: Known) -> Known:
    if found.place:
        return Known(place=found.place.deeper("[]"))
    if found.item:
        return found.item
    if found.shape and found.shape.item:
        return Known(shape=found.shape.item)
    return Known(kind=str) if found.mapped else Known()


def _changed(found: Known, change: Write, scope: Scope) -> Known:
    if change.how == "append":
        return Known(item=known(change.value, scope)) if not found.item else found
    key, value = change.value
    name = known(key, scope).value
    shape = data(found)
    if not isinstance(name, str) or shape.type != "object":
        return found
    return Known(shape=object_of({**(shape.fields or {}), name: data(known(value, scope))}))


def _attribute(expr: ast.Attribute, scope: Scope) -> Known:
    if isinstance(expr.value, ast.Name):
        write = scope.found(f"{expr.value.id}.{expr.attr}", position(expr))
        if write:
            return _written(write, scope)
    if isinstance(expr.value, ast.Call) and isinstance(expr.value.func, ast.Name) and expr.value.func.id == "super":
        return _above(expr.attr, scope)
    on = known(expr.value, scope)
    return scope.reader.attribute(on, expr.attr) or member(on, expr.attr, scope.reader)


def _above(name: str, scope: Scope) -> Known:
    first = next(iter(inspect.signature(scope.source).parameters), "")
    owner = scope.given.get(first, Known())
    classes = owner.kind.__mro__ if isinstance(owner.kind, type) else ()
    at = next((index for index, cls in enumerate(classes) if inspect.unwrap(vars(cls).get(scope.source.__name__, int)) is scope.source), len(classes))
    found = next((vars(cls)[name] for cls in classes[at + 1 :] if name in vars(cls)), UNKNOWN)
    return Known(value=found, owner=owner) if inspect.isfunction(found) else Known()


def _of_class(cls: type, name: str, on: Known, reader: Reader) -> Known:
    thing = inspect.getattr_static(cls, name, UNKNOWN)
    if isinstance(thing, classmethod):
        return Known(value=thing.__func__, owner=on)
    if isinstance(thing, staticmethod):
        return Known(value=thing.__func__)
    if issubclass(cls, Enum) and name in cls.__members__:
        return Known(value=cls[name])
    owner = next((part for part in cls.__mro__ if name in vars(part)), cls)
    return in_memory(thing, owner, name, reader)


def _of_instance(on: Known, name: str, reader: Reader) -> Known:
    cls = on.kind
    if issubclass(cls, Enum) and name in ("value", "name"):
        return Known(shape=shape_of(cls)) if name == "value" else Known(kind=str)
    fields = getattr(cls, "__pydantic_fields__", {})
    hint = fields[name].annotation if name in fields else hints_of(cls).get(name)
    if hint is not None and get_origin(hint) is not None or isinstance(hint, type):
        return of_kind(hint)
    thing = inspect.getattr_static(cls, name, UNKNOWN)
    if isinstance(thing, (property, functools.cached_property)):
        function = thing.fget if isinstance(thing, property) else thing.func
        return _result(Known(value=function, owner=on), None, Scope(ast.Module([], []), {}, reader))
    if inspect.isfunction(thing):
        return Known(value=thing, owner=on)
    if thing is UNKNOWN:
        return _set_in_init(on, name, reader)
    return _of_class(cls, name, Known(value=cls), reader)


def _set_in_init(on: Known, name: str, reader: Reader) -> Known:
    init = on.kind.__init__
    scope = scope_of(init, reader) if inspect.isfunction(init) and is_own(init) else None
    if scope is None:
        return Known()
    own_name = next(iter(inspect.signature(init).parameters))
    writes = scope.writes.get(f"{own_name}.{name}", [])
    return _written(writes[-1], scope) if writes else Known()


def _call(expr: ast.Call, scope: Scope) -> Known:
    func = known(expr.func, scope)
    hooked = scope.reader.call(expr, func, scope)
    if hooked:
        return hooked
    if func.shape:
        return func
    on = known(expr.func.value, scope) if isinstance(expr.func, ast.Attribute) else Known()
    name = expr.func.attr if isinstance(expr.func, ast.Attribute) else getattr(expr.func, "id", "")
    if on.place:
        return _from_place(on, name, expr, scope)
    found = queried(name, on, [known(part, scope) for part in expr.args])
    if found:
        return found
    if isinstance(func.value, type):
        return _made(func.value, expr, scope)
    if inspect.isfunction(func.value) and func.value.__name__ not in ("asdict", "model_dump", "model_dump_json", "deepcopy", "copy", "dict", "loads", "dumps"):
        found = _result(func, expr, scope)
        return found if found.is_known else _by_name(name, on, expr, scope)
    return _by_name(name, on, expr, scope)


def _from_place(on: Known, name: str, expr: ast.Call, scope: Scope) -> Known:
    if name in ("get", "getlist", "pop", "setdefault") and expr.args:
        key = known(expr.args[0], scope).value
        kind = argument(expr, scope, 2, "type").value
        return Known(place=on.place.deeper(key), kind=kind if isinstance(kind, type) else None) if isinstance(key, str) else Known()
    if name in ("dict", "to_dict", "copy", "decode"):
        return on
    return Known(kind=str) if name in TEXT_METHODS else Known()


def _made(cls: type, expr: ast.Call, scope: Scope) -> Known:
    first = argument(expr, scope, 0)
    if cls in (list, tuple, set, frozenset, reversed):
        return replace(first, kind=None, live=None) if first.item else Known(item=item_of(first)) if first.is_known else Known(shape=Shape("array"))
    if cls is enumerate:
        return Known(item=Known(parts=(Known(kind=int), item_of(first))))
    if cls is zip:
        return Known(item=Known(parts=tuple(item_of(known(part, scope)) for part in expr.args)))
    if cls is map:
        return Known(item=_result(first, None, scope) if inspect.isfunction(first.value) else Known())
    if cls is dict:
        given = {keyword.arg: data(known(keyword.value, scope)) for keyword in expr.keywords if keyword.arg}
        return Known(shape=object_of({**(data(first).fields or {}), **given}))
    if cls is str and "args" in first.attributes:
        return next(iter(first.attributes["args"].parts), Known(value=""))
    if cls is str and data(first).type in ("uuid", "email", "url"):
        return Known(shape=data(first))
    if cls in (str, int, float) and isinstance(first.value, (str, int, float)) and cls is type(first.value):
        return first
    return Known(kind=cls, built=(expr, scope))


def _result(func: Known, call: ast.Call | None, scope: Scope) -> Known:
    annotation = hints_of(func.value).get("return")
    if func.owner and (isinstance(annotation, TypeVar) or getattr(annotation, "_name", "") == "Self"):
        return Known(kind=func.owner.value) if isinstance(func.owner.value, type) else func.owner
    typed = of_kind(annotation)
    code = getattr(inspect.unwrap(func.value), "__code__", None)
    if not _is_vague(typed) or code in scope.reader.open:
        return typed
    inner = entered(func, call, scope)
    if inner is None:
        return typed
    scope.reader.open.add(code)
    try:
        found = returned(inner)
    finally:
        scope.reader.open.discard(code)
    return found if found.is_known else typed


def _by_name(name: str, on: Known, expr: ast.Call, scope: Scope) -> Known:
    first = argument(expr, scope, 0)
    if name == "loads" and first.place or name == "dumps":
        return first
    if name == "isoformat":
        day = on.is_a(date) and not on.is_a(datetime)
        return Known(shape=Shape("date") if day else Shape("date and time", example="2027-01-14T09:30:00+00:00"), nullable=on.nullable)
    if name == "strftime":
        return Known(shape=Shape("string", example=SAMPLE_TIME.strftime(first.value) if isinstance(first.value, str) else None))
    if name == "format" and isinstance(on.value, str):
        return _written_text(on.value)
    if name in TEXT_METHODS:
        return on if isinstance(on.value, str) and name == "strip" else Known(kind=str)
    if name in ("model_dump", "dict", "model_dump_json") and on.is_known:
        return _dumped(on, expr, scope, name == "model_dump_json")
    if name in ("asdict", "deepcopy", "sorted", "abs", "jsonable_encoder"):
        return Known(shape=data(first)) if name == "asdict" else first
    if name in ("model_copy", "copy"):
        return on if on.is_known else first
    if name in ("min", "max", "next"):
        return item_of(first) if first.item or first.place else first
    if name in ("len", "count", "index"):
        return Known(kind=int)
    if name in ("round", "sum"):
        whole = name == "round" and len(expr.args) == 1 or name == "sum" and data(item_of(first)).type == "integer"
        return Known(kind=int if whole else float)
    if name in ("any", "all", "isinstance", "startswith", "endswith", "exists", "hasattr", "has_next", "has_previous"):
        return Known(kind=bool)
    if name == "total_seconds":
        return Known(kind=float)
    if name == "pop" and on.item:
        return on.item
    return _from_mapping(name, on, first)


def _from_mapping(name: str, on: Known, first: Known) -> Known:
    if name == "get" and isinstance(first.value, str) and on.shape and first.value in (on.shape.fields or {}):
        return Known(shape=on.shape.fields[first.value], nullable=True)
    if not on.mapped:
        return Known()
    if name == "get":
        return replace(on.mapped, nullable=True)
    if name == "values":
        return Known(item=on.mapped)
    return Known(item=Known(parts=(Known(kind=str), on.mapped))) if name == "items" else Known()


def _dumped(on: Known, expr: ast.Call, scope: Scope, as_json: bool) -> Known:
    shape = data(on)
    left_out = next((keyword.value for keyword in expr.keywords if keyword.arg == "exclude"), None)
    names = {known(part, scope).value for part in left_out.elts} if isinstance(left_out, ast.Set) else set()
    if shape.fields:
        shape = replace(shape, fields={name: field for name, field in shape.fields.items() if name not in names})
    as_json = as_json or argument(expr, scope, 9, "mode").value == "json"
    return Known(shape=dated(shape, {"date": "2027-01-14", "date and time": "2027-01-14T09:30:00Z"}) if as_json else shape)


def dated(shape: Shape, examples: dict[str, str]) -> Shape:
    for type_name, example in examples.items():
        shape = shape.retyped(type_name, type_name, example)
    return shape


def _subscript(expr: ast.Subscript, scope: Scope) -> Known:
    on = known(expr.value, scope)
    if isinstance(expr.slice, ast.Slice):
        return on
    key = known(expr.slice, scope).value
    if on.place:
        return Known(place=on.place.deeper(key if isinstance(key, str) else "[]")) if isinstance(key, (str, int)) else Known()
    if on.parts:
        return on.parts[key] if isinstance(key, int) and -len(on.parts) <= key < len(on.parts) else Known()
    if on.shape and isinstance(key, str) and key in (on.shape.fields or {}):
        return Known(shape=on.shape.fields[key])
    return on.mapped or item_of(on)


def _dict(expr: ast.Dict, scope: Scope) -> Known:
    fields: dict[str, Shape] = {}
    for key, value in zip(expr.keys, expr.values):
        if key is None:
            fields.update(data(known(value, scope)).fields or {})
            continue
        name = known(key, scope).value
        name = name.value if isinstance(name, Enum) else name
        if name is UNKNOWN:
            return Known(kind=dict, mapped=known(value, scope))
        shape = data(known(value, scope))
        fields[str(name)] = replace(shape, example=None) if SECRET_NAME.search(str(name)) else shape
    return Known(shape=object_of(fields))


def _first_or(values: list[Known]) -> Known:
    found = either([value for value in values if value.value is not None])
    return replace(found, nullable=any(value.value is None for value in values[-1:]))


def _sum(expr: ast.BinOp, scope: Scope) -> Known:
    left, right = known(expr.left, scope), known(expr.right, scope)
    kinds = data(left).type, data(right).type
    if "string" in kinds:
        if isinstance(expr.op, ast.Add):
            return _written_text(_text_part(expr.left, scope) + _text_part(expr.right, scope))
        return left if isinstance(left.value, str) else Known(kind=str)
    if "object" in kinds and isinstance(expr.op, ast.BitOr):
        return Known(shape=object_of({**(data(left).fields or {}), **(data(right).fields or {})}))
    if "array" in kinds:
        return left if left.is_known else right
    whole = kinds == ("integer", "integer") and not isinstance(expr.op, ast.Div)
    return Known(kind=Decimal if "decimal" in kinds else int if whole else float)


def _written_text(text: str) -> Known:
    return Known(shape=Shape("string", example=text))


def _text_part(expr: ast.expr, scope: Scope) -> str:
    inner = expr.value if isinstance(expr, ast.FormattedValue) else expr
    if isinstance(inner, ast.JoinedStr):
        return "".join(_text_part(part, scope) for part in inner.values)
    text = text_of(known(inner, scope))
    return f"{{{_name_of(inner)}}}" if text is None else text


def _name_of(expr: ast.expr) -> str:
    match expr:
        case ast.Name():
            return expr.id
        case ast.Attribute():
            return expr.attr
        case ast.Subscript(slice=ast.Constant(value=str())):
            return expr.slice.value
        case ast.Call(func=ast.Attribute()):
            return _name_of(expr.func.value)
        case ast.Call(args=[first, *_]):
            return _name_of(first)
    return "value"


def _is_simple(kind: Any) -> bool:
    return isinstance(kind, type) and kind.__module__ in ("builtins", "datetime", "decimal", "uuid")


def _is_vague(found: Known) -> bool:
    if found.parts or found.kind in (dict, list, tuple, set, object, Mapping):
        return not found.mapped or _is_vague(found.mapped)
    if found.item:
        return _is_vague(found.item)
    return not found.is_known or isinstance(found.kind, type) and found.kind.__name__.endswith("Response")
