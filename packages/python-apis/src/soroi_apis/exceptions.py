from __future__ import annotations

import ast
import inspect
from dataclasses import replace

from soroi_apis.scope import Known, Reader, Scope, scope_of
from soroi_apis.source import is_own
from soroi_apis.values import bound, known, member


def with_attributes(error: Known, reader: Reader) -> Known:
    cls = error.value if isinstance(error.value, type) else error.kind
    if not isinstance(cls, type):
        return error
    given = _of_init(cls.__mro__, *error.built) if error.built else {}
    usual = _of_class(cls, reader)
    given = {name: value for name, value in given.items() if value.value is not None or name not in usual}
    return Known(kind=cls, attributes={**usual, **given})


def _of_class(cls: type, reader: Reader) -> dict[str, Known]:
    names = [name for part in cls.__mro__ if is_own(part) for name in vars(part) if not name.startswith("_")]
    found = {name: member(Known(value=cls), name, reader) for name in names}
    return {name: value for name, value in found.items() if not callable(value.value)}


def _of_init(classes: tuple[type, ...], call: ast.Call, scope: Scope) -> dict[str, Known]:
    at = next((index for index, cls in enumerate(classes) if inspect.isfunction(vars(cls).get("__init__"))), None)
    if at is None:
        return _positional(call, scope)
    init = vars(classes[at])["__init__"]
    if not is_own(init):
        return _from_signature(init, call, scope)
    inner = scope_of(init, scope.reader)
    if inner is None:
        return {}
    own_name = inner.function.args.args[0].arg
    inner = replace(inner, given=bound(inner, Known(kind=classes[at]), call, scope))
    attributes: dict[str, Known] = {}
    for node in inner.nodes:
        if isinstance(node, ast.Call) and ast.unparse(node.func).endswith(".__init__"):
            attributes.update(_of_init(classes[at + 1 :], node, inner))
    for target, writes in inner.writes.items():
        if target.startswith(f"{own_name}.") and writes[-1].how == "value":
            attributes[target.removeprefix(f"{own_name}.")] = known(writes[-1].value, inner)
    return attributes


def _from_signature(init: object, call: ast.Call, scope: Scope) -> dict[str, Known]:
    names = list(inspect.signature(init).parameters)[1:]
    given = {name: known(value, scope) for name, value in zip(names, call.args)}
    return {**given, **{keyword.arg: known(keyword.value, scope) for keyword in call.keywords if keyword.arg}}


def _positional(call: ast.Call, scope: Scope) -> dict[str, Known]:
    return {"args": Known(parts=tuple(known(value, scope) for value in call.args))}
