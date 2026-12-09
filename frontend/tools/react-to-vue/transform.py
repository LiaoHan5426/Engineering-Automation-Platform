#!/usr/bin/env python3
"""Lightweight React TSX -> Vue 3 TSX migration helper (for selective porting, not dual-edition generation)."""
import argparse
from pathlib import Path
import re

MANUAL_HOOKS = ("useEffect", "useLayoutEffect", "useContext", "useSyncExternalStore", "useRef", "useReducer")


def transform_tsx(source: str) -> tuple[str, list[str]]:
    """Apply safe mechanical JSX attribute conversions and flag hooks needing Vue adapter review."""
    notes: list[str] = []
    out = re.sub(r"\bclassName=", "class=", source)
    out = re.sub(r"\bhtmlFor=", "for=", out)
    for hook in MANUAL_HOOKS:
        if re.search(rf"\b{hook}\b", out):
            notes.append(f"Manual Vue adaptation required for {hook}")
    return out, notes


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    transformed, notes = transform_tsx(args.input.read_text(encoding="utf-8"))
    if args.output is not None:
        args.output.write_text(transformed, encoding="utf-8")
    else:
        print(transformed, end="")
    for note in notes:
        print(f"# NOTE: {note}")


if __name__ == "__main__":
    main()
