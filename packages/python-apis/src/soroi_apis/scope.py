from __future__ import annotations

import ast
import builtins
import sys
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from types import FunctionType, ModuleType
from typing import Any

from soroi_apis.shape import Answer, Shape
from soroi_apis.source import FunctionNode, function_node, own_nodes

UNKNOWN: Any = type("Unknown", (), {"__bool__": lambda self: False})()

Position = tuple[int, int]


@dataclass(frozen=True)
class Place:
    where: str
    path: str = ""

    def deeper(self, name: str) -> Place:
        if self.where == "meta":
            return Place("header", name[5:].replace("_", "-").title()) if name.startswith("HTTP_") else self
        joined = f"{self.path}{name}" if name == "[]" or not self.path else f"{self.path}.{name}"
        return Place(self.where, joined)


@dataclass(frozen=True)
class Known:
    value: Any = UNKNOWN
    kind: Any = None
    shape: Shape | None = None
    item: Known | None = None
    mapped: Known | None = None
    parts: tuple[Known, ...] = ()
    owner: Known | None = None
    live: Any = None
    place: Place | None = None
    answer: Answer | None = None
    built: tuple[ast.Call, Scope] | None = None
    attributes: Mapping[str, Known] = field(default_factory=dict)
    nullable: bool = False

    def is_a(self, cls: type | tuple[type, ...]) -> bool:
        return isinstance(self.kind, type) and issubclass(self.kind, cls)

    def is_class(self, cls: type | tuple[type, ...]) -> bool:
        return isinstance(self.value, type) and issubclass(self.value, cls)

    @property
    def is_known(self) -> bool:
        return self.value is not UNKNOWN or any(
            part is not None for part in (self.kind, self.shape, self.item, self.mapped, self.live, self.place, self.answer)
        ) or bool(self.parts)


@dataclass
class Reader:
    attribute: Callable[[Known, str], Known | None]
    call: Callable[[ast.Call, Known, Scope], Known | None]
    answer: Callable[[ast.expr | None, Scope], Answer]
    refused: Callable[[ast.Call, Known, Scope], Answer | None]
    raised: Callable[[Known], Answer | None]
    loads: Callable[[ast.Call, Known, Scope], Shape | None]
    needed: str = "name"
    depth: int = 0
    open: set[Any] = field(default_factory=set)


@dataclass
class Write:
    at: Position
    how: str
    value: Any


@dataclass
class Scope:
    function: FunctionNode
    names: Mapping[str, Any]
    reader: Reader
    given: Mapping[str, Known] = field(default_factory=dict)
    source: FunctionType | None = None

    def __post_init__(self) -> None:
        self.writes: dict[str, list[Write]] = {}
        self.seen: dict[int, Known] = {}
        self.nodes = own_nodes(self.function)
        for node in self.nodes:
            self._note(node)

    @property
    def module(self) -> ModuleType | None:
        return sys.modules.get(self.names.get("__name__", ""))

    def found(self, name: str, at: Position) -> Write | None:
        before = [write for write in self.writes.get(name, []) if write.at <= at and write.how not in ("key", "append")]
        return before[-1] if before else None

    def changes(self, name: str, at: Position) -> list[Write]:
        last = self.found(name, at)
        since = last.at if last else (0, 0)
        return [write for write in self.writes.get(name, []) if write.how in ("key", "append") and since <= write.at <= at]

    def global_named(self, name: str) -> Any:
        return self.names.get(name, getattr(builtins, name, UNKNOWN))

    def _note(self, node: ast.AST) -> None:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                self._write(target, _end(node), "value", node.value)
        elif isinstance(node, ast.AnnAssign):
            self._write(node.target, _end(node), "annotation", node)
        elif isinstance(node, ast.NamedExpr):
            self._write(node.target, _end(node), "value", node.value)
        elif isinstance(node, (ast.For, ast.AsyncFor)):
            self._write(node.target, _end(node.iter), "item", node.iter)
        elif isinstance(node, (ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp)):
            for loop in node.generators:
                self._write(loop.target, position(node), "item", loop.iter)
        elif isinstance(node, ast.withitem) and node.optional_vars:
            self._write(node.optional_vars, _end(node.optional_vars), "value", node.context_expr)
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "append" and isinstance(node.func.value, ast.Name):
            self.writes.setdefault(node.func.value.id, []).append(Write(_end(node), "append", node.args[0]))
        elif isinstance(node, ast.ImportFrom):
            for name in node.names:
                self.writes.setdefault(name.asname or name.name, []).append(Write(_end(node), "import", ("." * node.level + (node.module or ""), name.name)))
        elif isinstance(node, ast.ExceptHandler) and node.name and node.type:
            self.writes.setdefault(node.name, []).append(Write(_end(node.type), "caught", node.type))

    def _write(self, target: ast.expr, at: Position, how: str, value: Any) -> None:
        if isinstance(target, ast.Name):
            self.writes.setdefault(target.id, []).append(Write(at, how, value))
        elif isinstance(target, ast.Attribute) and isinstance(target.value, ast.Name):
            self.writes.setdefault(f"{target.value.id}.{target.attr}", []).append(Write(at, how, value))
        elif isinstance(target, ast.Subscript) and isinstance(target.value, (ast.Name, ast.Attribute)):
            self.writes.setdefault(ast.unparse(target.value), []).append(Write(at, "key", (target.slice, value)))
        elif isinstance(target, (ast.Tuple, ast.List)):
            for index, part in enumerate(target.elts):
                self._write(part, at, "part", (how, value, index))


def scope_of(function: Any, reader: Reader, given: Mapping[str, Known] | None = None) -> Scope | None:
    node = function_node(function)
    if node is None:
        return None
    return Scope(node, {**function.__globals__, **closed_over(function)}, reader, given or {}, function)


def closed_over(function: FunctionType) -> dict[str, Any]:
    found = {}
    for name, cell in zip(function.__code__.co_freevars, function.__closure__ or ()):
        try:
            found[name] = cell.cell_contents
        except ValueError:
            continue
    return found


def module_scope(module: ModuleType, reader: Reader) -> Scope:
    return Scope(ast.Module([], []), vars(module), reader)


def position(node: ast.AST) -> Position:
    return node.lineno, node.col_offset


def _end(node: ast.AST) -> Position:
    return node.end_lineno, node.end_col_offset
