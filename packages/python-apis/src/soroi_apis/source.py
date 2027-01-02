from __future__ import annotations

import ast
import inspect
import sys
import sysconfig
import tokenize
from collections.abc import Iterator
from functools import lru_cache
from importlib.util import resolve_name
from pathlib import Path
from types import ModuleType
from typing import Any

FunctionNode = ast.FunctionDef | ast.AsyncFunctionDef | ast.Lambda | ast.Module

INNER = (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda, ast.ClassDef)

NOT_OWN = (sysconfig.get_path("stdlib"), sysconfig.get_path("platstdlib"), str(Path(__file__).parent))


def is_own(thing: Any) -> bool:
    file = file_of(thing)
    return file is not None and not file.startswith(NOT_OWN) and not {"site-packages", "dist-packages"} & set(Path(file).parts)


def file_of(thing: Any) -> str | None:
    code = getattr(thing, "__code__", None)
    module = thing if isinstance(thing, ModuleType) else sys.modules.get(getattr(thing, "__module__", None) or "")
    file = code.co_filename if code else getattr(module, "__file__", None)
    return file if file and Path(file).is_file() else None


def function_node(function: Any) -> FunctionNode | None:
    file = file_of(function)
    if file is None or not inspect.isfunction(function):
        return None
    return _functions(file).get((function.__code__.co_name, function.__code__.co_firstlineno))


def class_node(cls: type) -> ast.ClassDef | None:
    file = file_of(cls)
    found = [node for node in ast.walk(_tree(file)) if isinstance(node, ast.ClassDef) and node.name == cls.__name__] if file else []
    return found[-1] if found else None


@lru_cache(maxsize=None)
def own_nodes(function: FunctionNode) -> tuple[ast.AST, ...]:
    body = [function.body] if isinstance(function, ast.Lambda) else function.body
    return tuple(inner for node in body for inner in _inside(node))


def field_docs(cls: type) -> dict[str, str]:
    docs: dict[str, str] = {}
    for part in reversed(cls.__mro__):
        node = class_node(part) if is_own(part) else None
        for field, after in zip(node.body, node.body[1:]) if node else ():
            target = field.target if isinstance(field, ast.AnnAssign) else field.targets[0] if isinstance(field, ast.Assign) else None
            if isinstance(target, ast.Name) and isinstance(after, ast.Expr) and isinstance(after.value, ast.Constant) and isinstance(after.value.value, str):
                docs[target.id] = inspect.cleandoc(after.value.value)
    return docs


def written(owner: ModuleType | type, name: str) -> tuple[ast.Assign | ast.AnnAssign, ModuleType] | None:
    file = file_of(owner)
    if file is None:
        return None
    node = class_node(owner) if isinstance(owner, type) else _tree(file)
    module = sys.modules[owner.__module__] if isinstance(owner, type) else owner
    found = None
    for part in node.body if node else ():
        targets = part.targets if isinstance(part, ast.Assign) else [part.target] if isinstance(part, ast.AnnAssign) else []
        if any(isinstance(target, ast.Name) and target.id == name for target in targets):
            found = part, module
        if isinstance(part, ast.ImportFrom):
            found = _imported(part, name, module) or found
    return found


def _imported(node: ast.ImportFrom, name: str, module: ModuleType) -> tuple[ast.Assign | ast.AnnAssign, ModuleType] | None:
    for alias in node.names:
        if (alias.asname or alias.name) == name:
            source = sys.modules.get(resolve_name("." * node.level + (node.module or ""), module.__package__))
            return written(source, alias.name) if source and is_own(source) else None
    return None


def _inside(node: ast.AST) -> Iterator[ast.AST]:
    yield node
    for child in ast.iter_child_nodes(node):
        if not isinstance(node, INNER):
            yield from _inside(child)


@lru_cache(maxsize=None)
def _tree(file: str) -> ast.Module:
    with tokenize.open(file) as source:
        return ast.parse(source.read())


@lru_cache(maxsize=None)
def _functions(file: str) -> dict[tuple[str, int], FunctionNode]:
    functions: dict[tuple[str, int], FunctionNode] = {}
    for node in ast.walk(_tree(file)):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            functions[node.name, min([node.lineno, *(decorator.lineno for decorator in node.decorator_list)])] = node
        if isinstance(node, ast.Lambda):
            functions["<lambda>", node.lineno] = node
    return functions
