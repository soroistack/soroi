from __future__ import annotations

import inspect
import re
from typing import Any

IRREGULAR = {"person": "people", "child": "children"}
VIEW_ENDINGS = re.compile(
    r"(ListCreate|RetrieveUpdateDestroy|RetrieveUpdate|RetrieveDestroy|List|Details?|Retrieve|Create|Update|Destroy|Delete|Collection|Item)?"
    r"(ModelViewSet|ViewSet|Viewset|APIView|ApiView|View|Resource|API)?$"
)

SECTIONS = re.compile(
    r"^(:\w+.*:|(Args|Arguments|Parameters|Params|Returns|Return|Raises|Yields|Attributes|Examples?):?)\s*$|^:(param|return|raise|type|rtype)",
)


def words(name: str) -> str:
    parts = re.split(r"[._\-\s]+|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])", name)
    return " ".join(part if len(part) > 1 and part.isupper() else part.lower() for part in parts if part)


def snake(name: str) -> str:
    return words(name).lower().replace(" ", "_")


def capital(text: str) -> str:
    return text[:1].upper() + text[1:]


def plural(name: str) -> str:
    for one, many in IRREGULAR.items():
        if name.endswith(one):
            return name.removesuffix(one) + many
    if re.search(r"[^aeiou]y$", name):
        return f"{name[:-1]}ies"
    return f"{name}es" if re.search(r"(s|x|z|ch|sh)$", name) else f"{name}s"


def singular(name: str) -> str:
    for one, many in IRREGULAR.items():
        if name.endswith(many):
            return name.removesuffix(many) + one
    if re.search(r"[^aeiou]ies$", name):
        return f"{name[:-3]}y"
    if re.search(r"(ss|us|x|z|ch|sh)es$", name):
        return name[:-2]
    return name[:-1] if re.search(r"[^su]s$", name) else name


def thing_of(class_name: str) -> str:
    return singular(words(VIEW_ENDINGS.sub("", class_name, count=1) or class_name))


def header_name(name: str) -> str:
    return name.title() if name.islower() else name


def described(target: Any) -> tuple[str | None, str | None]:
    text = docstring_text(target.__doc__)
    if not text:
        return None, None
    first, _, rest = text.partition("\n\n")
    if len(first) > 80:
        return None, text
    return first.rstrip("."), rest or None


def docstring_text(docstring: str | None) -> str:
    lines: list[str] = []
    for line in inspect.cleandoc(docstring or "").split("\f")[0].split("\n"):
        if SECTIONS.match(line.strip()):
            break
        lines.append(line.rstrip())
    return re.sub(r"(?<!\n)\n(?![\n\-*])", " ", "\n".join(lines).strip())
