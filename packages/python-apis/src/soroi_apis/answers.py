from __future__ import annotations

import ast
from collections.abc import Iterator
from dataclasses import replace
from typing import Any

from soroi_apis.branches import only_for
from soroi_apis.exceptions import with_attributes
from soroi_apis.scope import Known, Reader, Scope, scope_of
from soroi_apis.shape import Answer, Shape, object_of
from soroi_apis.values import data, entered, known, status_of

MAX_STEPS = 5


def steps(scope: Scope, depth: int = 0, been: set[Any] | None = None) -> Iterator[tuple[ast.AST, Scope]]:
    been = been if been is not None else set()
    for node in scope.nodes:
        yield node, scope
        if not isinstance(node, ast.Call) or depth == MAX_STEPS:
            continue
        func = known(node.func, scope)
        inner = entered(func, node, scope)
        if inner is None:
            continue
        key = inner.source, tuple((name, repr(given.value)) for name, given in inner.given.items())
        if key not in been:
            been.add(key)
            yield from steps(inner, depth + 1, been)


def errors(scope: Scope) -> list[Answer]:
    found = []
    for node, inside in steps(scope):
        answer = None
        if isinstance(node, ast.Raise) and node.exc:
            answer = scope.reader.raised(with_attributes(known(node.exc, inside), scope.reader))
        if isinstance(node, ast.Call):
            answer = scope.reader.refused(node, known(node.func, inside), inside)
        if answer:
            found.append(answer)
    return found


def returns(scope: Scope, depth: int = 0) -> list[Answer]:
    answers = []
    for node in scope.nodes:
        if isinstance(node, ast.Return):
            answers.extend(_answers(node.value, scope, depth))
    return answers


def handled(handler: Any, error: Known, reader: Reader, at: int = -1) -> Answer | None:
    scope = scope_of(handler, reader)
    if scope is None:
        return None
    name = [argument.arg for argument in scope.function.args.args][at]
    return next(iter(returns(only_for(replace(scope, given={name: error}), {}, name))), None)


def changed(answer: Answer, expr: ast.expr | None, scope: Scope) -> Answer:
    if not isinstance(expr, ast.Name):
        return answer
    at = expr.lineno, expr.col_offset
    status, body = (scope.found(f"{expr.id}.{name}", at) for name in ("status_code", "data"))
    if status and status.how == "value":
        answer = replace(answer, status=status_of(known(status.value, scope)) or answer.status)
    if body and body.how == "value":
        answer = replace(answer, shape=data(known(body.value, scope)))
    for change in scope.changes(f"{expr.id}.data", at):
        key, value = change.value
        fields = (answer.shape.fields if answer.shape else None) or {}
        answer = replace(answer, shape=object_of({**fields, str(known(key, scope).value): data(known(value, scope))}))
    return answer


def refusal(status: int, field: str, message: str | None) -> Answer:
    shape = object_of({field: Shape("string", example=message)}) if message else None
    return Answer(status, shape, message)


def _answers(expr: ast.expr | None, scope: Scope, depth: int) -> list[Answer]:
    if isinstance(expr, ast.Await):
        return _answers(expr.value, scope, depth)
    if isinstance(expr, ast.IfExp):
        return [*_answers(expr.body, scope, depth), *_answers(expr.orelse, scope, depth)]
    if isinstance(expr, ast.Call) and depth < MAX_STEPS and not scope.reader.call(expr, known(expr.func, scope), scope):
        inner = entered(known(expr.func, scope), expr, scope)
        if inner:
            return returns(inner, depth + 1) or [scope.reader.answer(expr, scope)]
    return [scope.reader.answer(expr, scope)]
