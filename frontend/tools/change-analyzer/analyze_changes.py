#!/usr/bin/env python3
"""Summarize upstream diff reports by module ownership, affected packages, and required verification gates."""
import argparse
from collections import defaultdict
import importlib.util
import json
from pathlib import Path

ANALYZE_PATH = Path(__file__).resolve().parents[1] / "upstream-sync" / "analyze.py"
_SPEC = importlib.util.spec_from_file_location("dsh_upstream_analyze", ANALYZE_PATH)
_ANALYZE = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(_ANALYZE)

GATE_MAP = {
    "passthrough": ["typecheck", "unit", "replay"],
    "contract": ["typecheck", "contract", "unit", "replay", "e2e"],
    "behavior-only": ["typecheck", "unit", "visual", "e2e"],
    "independent": ["typecheck", "build"],
    "excluded": [],
}


def package_of(local_path: str) -> str:
    parts = local_path.split("/")
    if len(parts) >= 4 and parts[0] == "packages" and parts[1] == "vue-ui":
        if parts[2] in ("chat", "workspace", "settings", "plugins"):
            return "/".join(parts[:4])
        return "/".join(parts[:3])
    if len(parts) >= 3 and parts[0] in ("packages", "apps"):
        return "/".join(parts[:3]) if parts[0] == "packages" else "/".join(parts[:2])
    return parts[0]


def summarize_changes(changes: list[dict]) -> dict:
    by_package: dict[str, dict] = {}
    gates: set[str] = set()
    for item in changes:
        path = item["path"]
        strategy = item.get("strategy") or _ANALYZE.strategy(path)
        local = item.get("localPath") or _ANALYZE.local_path(path)
        pkg = package_of(local)
        entry = by_package.setdefault(
            pkg, {"package": pkg, "strategies": set(), "statuses": defaultdict(int), "files": 0}
        )
        entry["strategies"].add(strategy)
        entry["statuses"][item.get("status", "M")] += 1
        entry["files"] += 1
        gates.update(GATE_MAP.get(strategy, []))

    packages_out = [
        {
            "package": entry["package"],
            "strategies": sorted(entry["strategies"]),
            "statuses": dict(sorted(entry["statuses"].items())),
            "files": entry["files"],
        }
        for entry in sorted(by_package.values(), key=lambda x: x["package"])
    ]
    return {
        "schemaVersion": 1,
        "packageCount": len(packages_out),
        "recommendedGates": sorted(gates),
        "packages": packages_out,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", required=True, type=Path, help="JSON report produced by tools/upstream-sync/analyze.py")
    parser.add_argument("--output", type=Path, help="Optional output path for the summary JSON")
    args = parser.parse_args()
    data = json.loads(args.report.read_text(encoding="utf-8"))
    summary = summarize_changes(data.get("changes", []))
    rendered = json.dumps(summary, ensure_ascii=False, indent=2) + "\n"
    if args.output is not None:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(rendered, encoding="utf-8")
    else:
        print(rendered, end="")


if __name__ == "__main__":
    main()
