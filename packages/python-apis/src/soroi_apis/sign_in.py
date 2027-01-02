from __future__ import annotations

import ast
import re
from dataclasses import dataclass

from soroi_apis.answers import steps
from soroi_apis.scope import Scope
from soroi_apis.values import known

KEY_HEADER = re.compile(r"key|token|auth|secret|signature", re.IGNORECASE)

SCHEME = re.compile(r"^(Bearer|Token|Basic|ApiKey|Api-Key)\b", re.IGNORECASE)


@dataclass(frozen=True)
class SignIn:
    header: str
    template: str
    value: str


def bearer(scheme: str = "Bearer") -> SignIn:
    return SignIn("Authorization", f"{scheme} {{{{token}}}}", "token")


BASIC = SignIn("Authorization", "Basic {{credentials}}", "credentials")


def key_in(header: str) -> SignIn:
    return bearer() if header.lower() == "authorization" else SignIn(header, "{{apiKey}}", "apiKey")


def session_in(cookie: str) -> SignIn:
    return SignIn("Cookie", f"{cookie}={{{{session}}}}", "session")


def sign_in_read_by(scope: Scope) -> SignIn | None:
    found = None
    for node, inside in steps(scope):
        place = known(node, inside).place if isinstance(node, (ast.Call, ast.Subscript, ast.Attribute)) else None
        if found is None and place and place.where == "header" and KEY_HEADER.search(place.path):
            found = key_in(place.path)
    return bearer(scheme_in(scope)) if found and found.header.lower() == "authorization" else found


def scheme_in(scope: Scope) -> str:
    texts = [node.value for node in scope.nodes if isinstance(node, ast.Constant) and isinstance(node.value, str)]
    return next((match[1] for match in map(SCHEME.match, texts) if match), "Bearer")
