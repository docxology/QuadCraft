#!/usr/bin/env python3
"""Check version consistency across pyproject, package, CITATION.cff, and CHANGELOG."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from _docxology_standard.versioning import check_versioning  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--package", default=None)
    args = parser.parse_args(argv)
    result = check_versioning(args.root, args.package)
    for item in result["checks"]:
        mark = {"pass": "PASS", "fail": "FAIL", "warn": "WARN"}.get(item["status"], item["status"].upper())
        print(f"[{mark}] {item['check']}: {item['detail']}")
    print(f"version={result['version']} package={result['package']} ok={result['ok']}")
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
