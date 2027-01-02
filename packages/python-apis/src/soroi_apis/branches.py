from __future__ import annotations

import ast
import copy
from collections.abc import Mapping
from dataclasses import replace
from typing import Any

from soroi_apis.scope import UNKNOWN, Scope
from soroi_apis.values import known

KIND = "kind of"

REQUESTS = ("request", "self.request", "flask.request")


def only_for(scope: Scope, facts: Mapping[str, Any], about: str = "") -> Scope:
    if isinstance(scope.function, ast.Lambda):
        return scope
    function = copy.copy(scope.function)
    function.body = _taken(scope.function.body, scope, {**facts, KIND: about})
    return replace(scope, function=function)


def _taken(body: list[ast.stmt], scope: Scope, facts: Mapping[str, Any]) -> list[ast.stmt]:
    taken: list[ast.stmt] = []
    for node in body:
        if isinstance(node, ast.If):
            settled = _settled(node.test, scope, facts)
            if settled is UNKNOWN:
                node = copy.copy(node)
                node.body, node.orelse = _taken(node.body, scope, facts), _taken(node.orelse, scope, facts)
                taken.append(node)
                continue
            taken.extend(_taken(node.body if settled else node.orelse, scope, facts))
        elif isinstance(node, (ast.With, ast.Try)):
            node = copy.copy(node)
            node.body = _taken(node.body, scope, facts)
            taken.append(node)
        else:
            taken.append(node)
        if taken and isinstance(taken[-1], (ast.Return, ast.Raise)):
            break
    return taken


def _settled(test: ast.expr, scope: Scope, facts: Mapping[str, Any]) -> Any:
    match test:
        case ast.UnaryOp(op=ast.Not()):
            inner = _settled(test.operand, scope, facts)
            return inner if inner is UNKNOWN else not inner
        case ast.BoolOp():
            values = [_settled(value, scope, facts) for value in test.values]
            decisive = isinstance(test.op, ast.Or)
            if any(value is not UNKNOWN and bool(value) is decisive for value in values):
                return decisive
            return UNKNOWN if UNKNOWN in values else not decisive
        case ast.Call(func=ast.Name(id="isinstance"), args=[ast.Name(id=name), kinds]) if name == facts[KIND]:
            one, other = known(test.args[0], scope).kind, known(kinds, scope)
            classes = tuple(part.value for part in other.parts) if other.parts else (other.value,)
            return issubclass(one, classes) if all(isinstance(each, type) for each in (one, *classes)) else UNKNOWN
        case ast.Compare(left=ast.Name(), ops=[ast.Is() | ast.IsNot() as op], comparators=[ast.Constant(value=None)]) if facts[KIND]:
            return isinstance(op, ast.IsNot) if known(test.left, scope).answer else UNKNOWN
        case ast.Name() if facts[KIND]:
            return True if known(test, scope).answer else UNKNOWN
        case ast.Compare(ops=[op], comparators=[right]):
            fact = _fact(test.left, facts)
            other = _plain(right, scope)
            if fact is UNKNOWN or other is UNKNOWN:
                return UNKNOWN
            if isinstance(op, (ast.In, ast.NotIn)):
                return (fact in other) is isinstance(op, ast.In)
            return (fact == other) is isinstance(op, ast.Eq) if isinstance(op, (ast.Eq, ast.NotEq)) else UNKNOWN
        case ast.Call(func=ast.Attribute(attr="startswith" | "endswith" as how), args=[part]):
            fact, other = _fact(test.func.value, facts), _plain(part, scope)
            return UNKNOWN if not isinstance(fact, str) or other is UNKNOWN else getattr(fact, how)(other)
    return UNKNOWN


def _fact(expr: ast.expr, facts: Mapping[str, Any]) -> Any:
    if isinstance(expr, ast.Attribute) and ast.unparse(expr.value) in REQUESTS:
        return facts.get(expr.attr, UNKNOWN)
    return UNKNOWN


def _plain(expr: ast.expr, scope: Scope) -> Any:
    try:
        return ast.literal_eval(expr)
    except ValueError:
        found = known(expr, scope)
        value = found.value if found.live is None else found.live
        return value if isinstance(value, (str, tuple, list, set, frozenset, dict)) else UNKNOWN
