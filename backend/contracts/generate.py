#!/usr/bin/env python3
"""Generate Pydantic v2 and TypeScript contract bindings from control-plane.schema.json."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCHEMA_PATH = ROOT / "backend" / "contracts" / "schema" / "control-plane.schema.json"
PY_OUT = ROOT / "backend" / "py" / "eap-server" / "eap_server" / "contracts_gen.py"
TS_OUT = ROOT / "frontend" / "packages" / "api-client" / "src" / "generated.ts"

PY_TYPES = {
    "string": "str",
    "integer": "int",
    "boolean": "bool",
    "object": "dict[str, Any]",
}

TS_TYPES = {
    "string": "string",
    "integer": "number",
    "boolean": "boolean",
    "object": "Record<string, unknown>",
}


def render_python(schema: dict) -> str:
    lines = [
        '"""AUTO-GENERATED from backend/contracts/schema/control-plane.schema.json. Do not edit by hand."""',
        "from __future__ import annotations",
        "",
        "from enum import Enum",
        "from typing import Any, Optional",
        "from pydantic import BaseModel, Field",
        "",
    ]
    for name, values in schema["enums"].items():
        lines.append(f"class {name}(str, Enum):")
        for v in values:
            lines.append(f'    {v.upper()} = "{v}"')
        lines.append("")

    for name, model in schema["models"].items():
        lines.append(f"class {name}(BaseModel):")
        req = set(model.get("required", []))
        for prop, spec in model["properties"].items():
            if "enumRef" in spec:
                base_t = spec["enumRef"]
            else:
                base_t = PY_TYPES[spec["type"]]
            nullable = spec.get("nullable", False) or (prop not in req)
            t_expr = f"Optional[{base_t}]" if nullable else base_t
            default = " = None" if nullable else ""
            lines.append(f"    {prop}: {t_expr}{default}")
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def render_typescript(schema: dict) -> str:
    lines = [
        "/* AUTO-GENERATED from backend/contracts/schema/control-plane.schema.json. Do not edit by hand. */",
        "",
    ]
    for name, values in schema["enums"].items():
        union = " | ".join(f'"{v}"' for v in values)
        lines.append(f"export type {name} = {union};")
    lines.append("")

    for name, model in schema["models"].items():
        lines.append(f"export interface {name} {{")
        req = set(model.get("required", []))
        for prop, spec in model["properties"].items():
            if "enumRef" in spec:
                base_t = spec["enumRef"]
            else:
                base_t = TS_TYPES[spec["type"]]
            opt = "?" if prop not in req else ""
            null_suffix = " | null" if spec.get("nullable", False) else ""
            lines.append(f"  readonly {prop}{opt}: {base_t}{null_suffix};")
        lines.append("}")
        lines.append("")

    lines.extend([
        "export type RpcResult<T> =",
        "  | { readonly ok: true; readonly value: T }",
        "  | { readonly ok: false; readonly error: RpcError };",
    ])
    return "\n".join(lines).rstrip() + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if generated files are out of date")
    args = parser.parse_args()

    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    py_text = render_python(schema)
    ts_text = render_typescript(schema)

    if args.check:
        for path, expected in ((PY_OUT, py_text), (TS_OUT, ts_text)):
            if not path.is_file() or path.read_text(encoding="utf-8") != expected:
                raise SystemExit(f"Contract drift detected in {path.relative_to(ROOT)}")
        print("Contract check passed.")
        return 0

    for path, content in ((PY_OUT, py_text), (TS_OUT, ts_text)):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        print(f"Generated {path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
