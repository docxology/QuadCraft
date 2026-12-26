#!/usr/bin/env python3
"""Audit one repository (or a fleet directory) against the docxology public standard."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from _docxology_standard.compliance import audit_fleet, audit_repo, format_markdown, json_dump  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    target = parser.add_mutually_exclusive_group(required=False)
    target.add_argument("--root", type=Path, default=ROOT, help="repository root (default: this checkout)")
    target.add_argument("--fleet", type=Path, help="directory containing repository checkouts")
    parser.add_argument("--json", action="store_true", dest="as_json")
    parser.add_argument("--package", default=None, help="package name under src/ (auto-detected when omitted)")
    args = parser.parse_args(argv)

    if args.fleet:
        reports = audit_fleet(args.fleet)
        if args.as_json:
            print(json_dump(reports))
        else:
            failed = [report["repo"] for report in reports if not report["ok"]]
            print(f"Audited {len(reports)} repositories: {len(reports) - len(failed)} passing, {len(failed)} failing.")
            for repo in failed:
                print(f"  FAIL {repo}")
        return 0 if all(report["ok"] for report in reports) else 1

    report = audit_repo(args.root, args.package)
    print(json_dump(report) if args.as_json else format_markdown(report))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
