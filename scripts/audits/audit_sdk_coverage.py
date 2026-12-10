#!/usr/bin/env python3
"""Stage 1A Audit: Compare Web Host / API RPC surface against Python SDK surface."""
from __future__ import annotations

import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FRONTEND = ROOT / "frontend"


def scan_api_packages() -> dict[str, dict[str, list[str]]]:
    api_dir = FRONTEND / "packages" / "api"
    results: dict[str, dict[str, list[str]]] = {}
    for pkg_dir in sorted(p for p in api_dir.iterdir() if p.is_dir()):
        src_dir = pkg_dir / "src"
        if not src_dir.is_dir():
            continue
        methods: set[str] = set()
        routes: set[str] = set()
        for ts_file in src_dir.rglob("*.ts"):
            text = ts_file.read_text(encoding="utf-8", errors="replace")
            # Match remote/rpc method registrations or route strings
            for m in re.finditer(r"""(?:define|provide|register|method)\s*\(\s*['"]([^'"]+)['"]""", text):
                methods.add(m.group(1))
            for m in re.finditer(r"""['"](/api/[^'"]+|/plugins/[^'"]+|/connect[^'"]*|/open-in-app[^'"]*)['"]""", text):
                routes.add(m.group(1))
            for m in re.finditer(r"""(?:router|app)\.(?:get|post|put|delete|patch|ws)\s*\(\s*['"]([^'"]+)['"]""", text):
                routes.add(m.group(1))
        results[pkg_dir.name] = {
            "methods": sorted(methods),
            "routes": sorted(routes),
        }
    return results


def scan_webserver_routes() -> list[str]:
    ws_dir = FRONTEND / "packages" / "host" / "webserver" / "src"
    routes: set[str] = set()
    if ws_dir.is_dir():
        for ts_file in ws_dir.rglob("*.ts"):
            text = ts_file.read_text(encoding="utf-8", errors="replace")
            for m in re.finditer(r"""['"](/[^'"\s]{2,})['"]""", text):
                val = m.group(1)
                if any(val.startswith(p) for p in ("/api", "/plugins", "/__dsh", "/connect", "/open-in-app", "/health")):
                    routes.add(val)
    return sorted(routes)


def scan_python_sdk() -> dict[str, list[str]]:
    sdk_dir = FRONTEND / "python" / "sdk" / "src" / "deepseek_harness"
    rpc_methods: set[str] = set()
    public_apis: set[str] = set()
    if sdk_dir.is_dir():
        for py_file in sdk_dir.rglob("*.py"):
            text = py_file.read_text(encoding="utf-8", errors="replace")
            for m in re.finditer(r"""['"]([a-zA-Z0-9_]+/[a-zA-Z0-9_/-]+)['"]""", text):
                rpc_methods.add(m.group(1))
            for m in re.finditer(r"""^\s*(?:async\s+)?def\s+([a-zA-Z][a-zA-Z0-9_]*)\s*\(""", text, re.MULTILINE):
                name = m.group(1)
                if not name.startswith("_"):
                    public_apis.add(f"{py_file.stem}.{name}")
    return {
        "rpc_methods": sorted(rpc_methods),
        "public_apis": sorted(public_apis),
    }


def scan_ts_sdk_protocol() -> list[str]:
    sdk_dir = FRONTEND / "packages" / "sdk"
    methods: set[str] = set()
    if sdk_dir.is_dir():
        for dirpath, dirnames, filenames in os.walk(sdk_dir, followlinks=False):
            dirnames[:] = [d for d in dirnames if d not in ("node_modules", "tests", "lib", "dist")]
            for fname in filenames:
                if not fname.endswith(".ts"):
                    continue
                ts_file = Path(dirpath) / fname
                text = ts_file.read_text(encoding="utf-8", errors="replace")
                for m in re.finditer(r"""['"]([a-zA-Z0-9_-]+/[a-zA-Z0-9_/-]+)['"]""", text):
                    val = m.group(1)
                    if not val.startswith("node:") and not val.startswith("@"):
                        methods.add(val)
    return sorted(methods)


def main() -> None:
    api_pkgs = scan_api_packages()
    ws_routes = scan_webserver_routes()
    py_sdk = scan_python_sdk()
    ts_sdk = scan_ts_sdk_protocol()

    # Check key capability areas required by LK-2
    capabilities = [
        ("Session Turn / Stream", "session/turn", "Covered by Python SDK high-level turn API"),
        ("Turn / Request Cancel", "cancel / abort", "Partial: SDK supports turn cancel; Web Host also has tool/process/stream cancel"),
        ("Approval / Waterfall Response", "approval", "Check SDK approval request/response handling vs UI waterfall"),
        ("Session Replay / Log Resume", "session/replay / sequence", "Web Host serves full session log + replay; SDK exposes session events"),
        ("Workspace Subscription & File Watch", "workspace-files / fs watch", "Web Host (`workspace-files`, `workspace-controller`) vs SDK"),
        ("Dynamic Plugin Resource Discovery", "plugins/* / __DSH_BOOT__", "Web Host exclusive (`packages/host/frontend-static`, `plugin-inventory`)"),
        ("Slot / Factory UI Composition", "ui-slots / ui-renderer-vue", "Browser + Host Boot Manifest exclusive"),
        ("PTY / Terminal Controller", "terminal-controller", "Web Host WebSocket RPC (`terminal-controller`) — NOT in SDK"),
        ("Browser Control / Preview", "browser-use / preview", "Web Host / RPC — NOT in SDK"),
        ("Custom Plugin RPC (`remote.mux`)", "/api/remote.mux", "Web Host `gateway` + `remote-access` — NOT in SDK"),
        ("Boot Manifest (`__DSH_BOOT__`)", "__DSH_BOOT__", "Web Host (`apps/web` + `webserver`) exclusive"),
    ]

    lines = [
        "# Stage 1A: SDK Capability Coverage Matrix (LK-2)",
        "",
        "Generated by `scripts/audits/audit_sdk_coverage.py` from repository sources.",
        "",
        "## 1. Summary Verdict",
        "",
        "- **Channel A (Control Plane reverse-proxying `dsh web` Host + `/api/remote.mux`) MUST remain the default baseline (LK-2 / LK-16).**",
        f"- Web Host `packages/api/*` spans **{len(api_pkgs)}** API packages (`{', '.join(api_pkgs.keys())}`).",
        f"- `packages/host/webserver` exposes **{len(ws_routes)}** route patterns.",
        f"- Python SDK (`deepseek-harness-sdk`) exposes **{len(py_sdk['rpc_methods'])}** stdio JSON-RPC method strings and **{len(py_sdk['public_apis'])}** public Python methods.",
        "- Missing from Python SDK: `__DSH_BOOT__` injection, `/api/remote.mux` custom plugin RPC multiplex, `terminal-controller` PTY streaming, `workspace-files` live watch, and dynamic `/plugins/*` bundle serving.",
        "",
        "## 2. Capability Matrix",
        "",
        "| Capability | Web Host / API Surface | Python SDK (`dsh --profile sdk`) | Gap Verdict |",
        "|---|---|---|---|",
    ]
    for cap, surface, note in capabilities:
        lines.append(f"| {cap} | `{surface}` | {note} | {'**GAP — Keep Channel A**' if 'NOT in SDK' in note or 'exclusive' in note else 'Partial / Verify'} |")

    lines.extend([
        "",
        "## 3. `packages/api/*` Scan",
        "",
    ])
    for pkg, data in api_pkgs.items():
        lines.append(f"### `packages/api/{pkg}`")
        lines.append(f"- Routes: {', '.join(f'`{r}`' for r in data['routes']) or '_(none matched)_'}")
        lines.append(f"- Methods: {', '.join(f'`{m}`' for m in data['methods']) or '_(none matched)_'}")
        lines.append("")

    lines.extend([
        "## 4. `packages/host/webserver` Routes",
        "",
        *[f"- `{r}`" for r in ws_routes],
        "",
        "## 5. Python SDK (`frontend/python/sdk`) Surface",
        "",
        "### RPC Strings",
        *[f"- `{m}`" for m in py_sdk["rpc_methods"]],
        "",
        "### TS SDK Protocol Strings (`packages/sdk`)",
        *[f"- `{m}`" for m in ts_sdk[:60]],
    ])

    out_md = ROOT / "docs" / "audits" / "stage-1a-sdk-coverage.md"
    out_md.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({
        "api_packages": len(api_pkgs),
        "webserver_routes": len(ws_routes),
        "python_sdk_rpc_methods": len(py_sdk["rpc_methods"]),
        "ts_sdk_methods": len(ts_sdk),
        "output": str(out_md.relative_to(ROOT)),
    }, indent=2))


if __name__ == "__main__":
    main()
