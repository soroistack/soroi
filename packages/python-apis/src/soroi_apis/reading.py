from __future__ import annotations

from collections.abc import Collection
from dataclasses import replace
from typing import Any

from soroi_apis.answers import errors, returns, steps
from soroi_apis.document import Call
from soroi_apis.request_inputs import Inputs, read_inputs
from soroi_apis.scope import Scope
from soroi_apis.sign_in import sign_in_read_by


def read_code(call: Call, scope: Scope) -> Inputs:
    inputs = read_inputs(steps(scope))
    for name, shape in inputs.query.fields.items():
        call.query.fields.setdefault(name, shape)
    for name, shape in inputs.headers.fields.items():
        if not (call.sign_in and name.lower() == call.sign_in.header.lower()):
            call.headers.fields.setdefault(name, shape)
    if call.body is None and inputs.json.fields:
        call.body = inputs.json
    if call.body is None and inputs.form.fields:
        call.body, call.body_type = inputs.form, "form"
    return inputs


def read_guard(call: Call, scope: Scope) -> None:
    refused = [answer for answer in [*returns(scope), *errors(scope)] if answer.status >= 400]
    if any(answer.status in (401, 403) for answer in refused):
        call.sign_in = call.sign_in or sign_in_read_by(scope)
    call.answers.extend(refused)
    read_code(call, scope)


def without(scope: Scope, functions: Collection[Any]) -> Scope:
    return replace(scope, names={name: thing for name, thing in scope.names.items() if not any(thing is each for each in functions)})
