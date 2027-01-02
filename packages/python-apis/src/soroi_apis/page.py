from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from functools import lru_cache
from html import escape
from importlib.resources import files
from typing import Any

ASSET_TYPES = {"apis.js": "text/javascript; charset=utf-8", "apis.css": "text/css; charset=utf-8"}

ONE_YEAR = "public, max-age=31536000, immutable"


@dataclass(frozen=True)
class Asset:
    content: bytes
    type: str
    version: str


@lru_cache(maxsize=None)
def asset(name: str) -> Asset:
    content = files("soroi_apis").joinpath("page", name).read_bytes()
    return Asset(content, ASSET_TYPES[name], hashlib.sha256(content).hexdigest()[:12])


def page_html(name: str, address: str) -> str:
    base = escape(address.rstrip("/"))
    return f"""<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light dark">
    <title>{escape(name)}</title>
    <link rel="stylesheet" href="{base}/apis.css?v={asset("apis.css").version}">
    <script type="module" src="{base}/apis.js?v={asset("apis.js").version}"></script>
</head>
<body>
    <div id="soroi-apis" data-doc="{base}/apis.json"></div>
</body>
</html>
"""


def document_json(document: dict[str, Any], site: str) -> str:
    servers = document.get("servers") or [{"name": "This site", "url": site.rstrip("/")}]
    return json.dumps({**document, "servers": servers}, ensure_ascii=False)
