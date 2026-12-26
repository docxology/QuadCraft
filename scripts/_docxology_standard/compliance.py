"""Repository conformance audit for the docxology public-repository standard."""

from __future__ import annotations

import json
import re
from pathlib import Path

import yaml

from . import STANDARD_NAME, STANDARD_VERSION
from .manuscript import check_manuscript, validate_manuscript
from .versioning import check_versioning

REPORT_SCHEMA = "docxology-compliance-report/1"

DEFAULT_PROFILE: dict[str, object] = {
    "standard": STANDARD_NAME,
    "standard_version": STANDARD_VERSION,
    "required_files": [
        "README.md",
        "LICENSE",
        "CITATION.cff",
        "CHANGELOG.md",
        "AGENTS.md",
        "CONTRIBUTING.md",
        "pyproject.toml",
        "docs/README.md",
        "docs/documentation-index.md",
        "docs/repository-standard.md",
        "docs/verification.md",
        "docs/manuscript/README.md",
        "docs/manuscript/config.yaml",
        "docs/manuscript/references.bib",
        "docs/api/README.md",
    ],
    "required_directories": ["docs", "docs/manuscript", "docs/api", "docs/guides", "tests", ".github/workflows"],
    "recommended_files": ["codemeta.json", "compliance_profile.yaml", "run.sh"],
    "tests": {"minimum_test_files": 1},
}


def load_profile(root: Path) -> dict[str, object]:
    """Load ``compliance_profile.yaml`` when present, merged over defaults."""
    profile = dict(DEFAULT_PROFILE)
    path = Path(root) / "compliance_profile.yaml"
    if path.is_file():
        try:
            loaded = yaml.safe_load(path.read_text(encoding="utf-8"))
        except yaml.YAMLError:
            loaded = None
        if isinstance(loaded, dict):
            profile.update(loaded)
    return profile


def _check(checks: list[dict[str, str]], check_id: str, level: str, ok: bool, detail: str, section: str) -> None:
    status = "pass" if ok else ("fail" if level == "required" else "warn")
    checks.append({"id": check_id, "section": section, "level": level, "status": status, "detail": detail})


def _nonempty(path: Path) -> bool:
    return path.is_file() and path.stat().st_size > 0


def _workflow_text(root: Path) -> str:
    directory = Path(root) / ".github" / "workflows"
    if not directory.is_dir():
        return ""
    return "\n".join(
        p.read_text(encoding="utf-8", errors="replace")
        for p in sorted(directory.iterdir())
        if p.suffix in {".yml", ".yaml"}
    )


def audit_repo(root: Path, package: str | None = None) -> dict[str, object]:
    """Audit *root* against the docxology public-repository standard."""
    original = Path(root)
    display_name = original.name if original.name not in {"", ".", ".."} else original.resolve().name
    root = original.resolve()
    profile = load_profile(root)
    checks: list[dict[str, str]] = []

    required_files = [str(item) for item in profile.get("required_files", [])]
    for rel in required_files:
        _check(checks, f"files.required.{rel}", "required", _nonempty(root / rel), rel, "files")
    for rel in [str(item) for item in profile.get("required_directories", [])]:
        _check(checks, f"dirs.required.{rel}", "required", (root / rel).is_dir(), rel, "layout")
    for rel in [str(item) for item in profile.get("recommended_files", [])]:
        _check(checks, f"files.recommended.{rel}", "recommended", _nonempty(root / rel), rel, "files")

    tests_dir = root / "tests"
    test_files = sorted(p for p in tests_dir.rglob("test_*.py") if p.is_file()) if tests_dir.is_dir() else []
    test_files += sorted(p for p in tests_dir.rglob("*_test.py") if p.is_file()) if tests_dir.is_dir() else []
    minimum = int((profile.get("tests") or {}).get("minimum_test_files", 1))
    _check(checks, "tests.suite", "required", len(test_files) >= minimum, f"{len(test_files)} test file(s)", "tests")

    workflow = _workflow_text(root)
    _check(checks, "ci.workflow", "required", bool(workflow.strip()), ".github/workflows/*.yml", "ci")
    ci_runs_tests = bool(re.search(r"pytest|uv run|npm test|pnpm test|run\.sh|make test|unittest", workflow))
    _check(checks, "ci.runs-tests", "required", ci_runs_tests, "workflow invokes tests", "ci")
    ci_checks_manuscript = bool(re.search(r"render_manuscript|check_manuscript|manuscript", workflow))
    _check(checks, "ci.checks-manuscript", "recommended", ci_checks_manuscript, "workflow validates manuscript", "ci")

    guides = sorted((root / "docs" / "guides").glob("*.md")) if (root / "docs" / "guides").is_dir() else []
    _check(checks, "docs.guides", "required", len(guides) >= 2, f"{len(guides)} guide(s)", "docs")
    releases = sorted((root / "docs" / "releases").glob("*.md")) if (root / "docs" / "releases").is_dir() else []
    _check(checks, "docs.releases", "recommended", bool(releases), f"{len(releases)} release note(s)", "docs")

    readme = (root / "README.md").read_text(encoding="utf-8", errors="replace").lower() if _nonempty(root / "README.md") else ""
    for token in ("docs/", "test", "license", "citation"):
        _check(checks, f"readme.{token}", "required", token in readme, f"README mentions {token!r}", "docs")

    for item in validate_manuscript(root):
        level = "required" if item["level"] == "required" else "recommended"
        _check(checks, item["check"], level, item["status"] == "pass", item["detail"], "manuscript")
    for item in check_manuscript(root):
        if item["check"].startswith("manuscript.render"):
            _check(checks, item["check"], "recommended", item["status"] == "pass", item["detail"], "manuscript")

    api_dir = root / "docs" / "api"
    api_entries = [p for p in (api_dir / "README.md", api_dir / "index.md") if _nonempty(p)] if api_dir.is_dir() else []
    _check(checks, "api.docs", "required", bool(api_entries), f"{len(api_entries)} API doc entr(ies)", "api")
    api_index = api_dir / "index.md"
    _check(checks, "api.index", "recommended", _nonempty(api_index), "docs/api/index.md generated index", "api")

    versioning = check_versioning(root, package)
    for item in versioning["checks"]:  # type: ignore[index]
        _check(
            checks,
            str(item["check"]),
            "required" if item["level"] == "required" else "recommended",
            item["status"] == "pass",
            str(item["detail"]),
            "versioning",
        )

    required = [c for c in checks if c["level"] == "required"]
    recommended = [c for c in checks if c["level"] == "recommended"]
    sections: dict[str, dict[str, int]] = {}
    for item in checks:
        bucket = sections.setdefault(item["section"], {"pass": 0, "fail": 0, "warn": 0})
        bucket[item["status"]] += 1
    required_failed = sum(1 for c in required if c["status"] == "fail")
    recommended_warn = sum(1 for c in recommended if c["status"] == "warn")
    report: dict[str, object] = {
        "schema": REPORT_SCHEMA,
        "standard": str(profile.get("standard", STANDARD_NAME)),
        "standard_version": str(profile.get("standard_version", STANDARD_VERSION)),
        "repo": display_name,
        "root": str(root),
        "ok": required_failed == 0,
        "score": {
            "required_total": len(required),
            "required_passed": len(required) - required_failed,
            "required_failed": required_failed,
            "recommended_total": len(recommended),
            "recommended_passed": len(recommended) - recommended_warn,
            "recommended_warnings": recommended_warn,
        },
        "sections": sections,
        "checks": checks,
    }
    return report


def format_markdown(report: dict[str, object]) -> str:
    """Render *report* as a concise Markdown status report."""
    score = report["score"]
    assert isinstance(score, dict)
    verdict = "PASS" if report["ok"] else "FAIL"
    lines = [
        f"## docxology public-repository compliance — `{report['repo']}`",
        "",
        f"Standard **{report['standard']} {report['standard_version']}** — **{verdict}**",
        "",
        f"- Required: {score['required_passed']}/{score['required_total']} passed ({score['required_failed']} failed)",
        f"- Recommended: {score['recommended_passed']}/{score['recommended_total']} passed ({score['recommended_warnings']} warnings)",
        "",
    ]
    for status, label in (("fail", "Failures (required)"), ("warn", "Warnings (recommended)")):
        rows = [c for c in report["checks"] if c["status"] == status]
        if rows:
            lines.append(f"### {label}")
            for item in rows:
                lines.append(f"- `{item['id']}` — {item['detail']}")
            lines.append("")
    lines.append("All required checks passed." if report["ok"] else "Resolve required failures before release.")
    return "\n".join(lines)


def audit_fleet(base: Path) -> list[dict[str, object]]:
    """Audit every git repository directly under *base* (one directory deep)."""
    base = Path(base).resolve()
    reports: list[dict[str, object]] = []
    if not base.is_dir():
        return reports
    for candidate in sorted(base.iterdir()):
        if not candidate.is_dir():
            continue
        looks_like_repo = (candidate / ".git").exists() or (
            (candidate / "README.md").is_file() and (candidate / "pyproject.toml").is_file()
        )
        if looks_like_repo:
            reports.append(audit_repo(candidate))
    return reports


def json_dump(report: object) -> str:
    """Serialize a report or list of reports deterministically."""
    return json.dumps(report, indent=2, sort_keys=True) + "\n"
