from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal, TypeVar

Target = TypeVar("Target", bound=Callable[..., Any])

MARKS = "_soroi_apis_marks"


@dataclass(frozen=True)
class EndpointMark:
    name: str | None
    about: str | None
    group: str | None
    hidden: bool


@dataclass(frozen=True)
class InputMark:
    name: str
    about: str | None
    example: Any
    type: str | None
    required: bool | None
    options: list[Any] | None
    where: Literal["path", "query", "header", "body"] | None


@dataclass(frozen=True)
class AnswerMark:
    status: int
    about: str | None
    example: Any


@dataclass(frozen=True)
class AnswerFieldMark:
    name: str
    about: str | None
    example: Any
    type: str | None


Mark = EndpointMark | InputMark | AnswerMark | AnswerFieldMark


def endpoint(
    name: str | None = None, about: str | None = None, *, group: str | None = None, hidden: bool = False
) -> Callable[[Target], Target]:
    return _marked(EndpointMark(name, about, group, hidden))


def input(
    name: str,
    about: str | None = None,
    *,
    example: Any = None,
    type: str | None = None,
    required: bool | None = None,
    options: list[Any] | None = None,
    where: Literal["path", "query", "header", "body"] | None = None,
) -> Callable[[Target], Target]:
    return _marked(InputMark(name, about, example, type, required, options, where))


def answer(status: int = 200, about: str | None = None, *, example: Any = None) -> Callable[[Target], Target]:
    return _marked(AnswerMark(status, about, example))


def answer_field(
    name: str, about: str | None = None, *, example: Any = None, type: str | None = None
) -> Callable[[Target], Target]:
    return _marked(AnswerFieldMark(name, about, example, type))


def marks_of(target: Any) -> list[Mark]:
    return vars(target).get(MARKS, [])


def _marked(mark: Mark) -> Callable[[Target], Target]:
    def add(target: Target) -> Target:
        setattr(target, MARKS, [mark, *marks_of(target)])
        return target

    return add
