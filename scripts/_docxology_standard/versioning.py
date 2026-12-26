"""Version consistency checks across the standard docxology metadata files.

The docxology fleet accepts Semantic Versioning (``MAJOR.MINOR.PATCH``) or a
date-based calendar version (``YYYY.MM.DD`` with an optional ``.N`` suffix).
Every repository must declare one version consistently in:

* ``pyproject.toml`` -> ``[project].version``
* the package ``__version__`` (``src/<package>/__init__.py``)
* ``CITATION.cff`` -> ``version``
* ``CHANGELOG.md`` -> newest released heading
"""

from __future__ import annotations

import re
import tomllib
from pathlib import Path

VERSION_PATTERN = re.compile(
    r"^(?:\d{4}\.\d{1,2}\.\d{1,2}(?:\.\d+)?|\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)$"
)
_CITATION_VERSION = re.compile(r'^version:\s*["\']?([^"\'\s#]+)', re.MULTILINE)
_PACKAGE_VERSION = re.compile(r'^__version__\s*=\s*["\']([^"\']+)["\']', re.MULTILINE)
_CHANGELOG_HEADING = re.compile(r"^##\s+\[?([^\]\s]+)\]?", re.MULTILINE)


def _check(name: str, level: str, ok: bool, detail: str) -> dict[str, str]:
    status = "pass" if ok else ("fail" if level == "required" else "warn")
    return {"check": name, "level": level, "status": status, "detail": detail}


def is_valid_version(version: str | None) -> bool:
    """Return True when *version* is SemVer- or CalVer-shaped."""
    return bool(version and VERSION_PATTERN.match(version))


def pyproject_version(root: Path) -> str | None:
    """Read ``[project].version`` from ``pyproject.toml``."""
    path = Path(root) / "pyproject.toml"
    if not path.is_file():
        return None
    try:
        data = tomllib.loads(path.read_text(encoding="utf-8"))
    except (OSError, tomllib.TOMLDecodeError):
        return None
    project = data.get("project")
    if not isinstance(project, dict):
        return None
    version = project.get("version")
    return version if isinstance(version, str) else None


def citation_version(root: Path) -> str | None:
    """Read the ``version`` field from ``CITATION.cff``."""
    path = Path(root) / "CITATION.cff"
    if not path.is_file():
        return None
    match = _CITATION_VERSION.search(path.read_text(encoding="utf-8"))
    return match.group(1) if match else None


def citation_fields(root: Path) -> dict[str, bool]:
    """Report presence of the core citation metadata fields."""
    path = Path(root) / "CITATION.cff"
    if not path.is_file():
        return {"title": False, "authors": False, "license": False, "repository-code": False}
    text = path.read_text(encoding="utf-8")
    return {
        "title": bool(re.search(r"^title:\s*\S", text, re.MULTILINE)),
        "authors": bool(re.search(r"^authors:\s*$", text, re.MULTILINE)),
        "license": bool(re.search(r"^license:\s*\S", text, re.MULTILINE)),
        "repository-code": bool(re.search(r"^repository-code:\s*\S", text, re.MULTILINE)),
    }


def package_version(root: Path, package: str | None = None) -> tuple[str | None, str | None]:
    """Return ``(package_name, version)`` for the first matching package."""
    src = Path(root) / "src"
    if not src.is_dir():
        return None, None
    candidates = [src / package] if package else sorted(p for p in src.iterdir() if p.is_dir())
    for candidate in candidates:
        init = candidate / "__init__.py"
        if init.is_file():
            match = _PACKAGE_VERSION.search(init.read_text(encoding="utf-8"))
            if match:
                return candidate.name, match.group(1)
    if package:
        return package, None
    return None, None


def changelog_versions(root: Path) -> list[str]:
    """Return CHANGELOG ``##`` heading versions, newest first, excluding Unreleased."""
    path = Path(root) / "CHANGELOG.md"
    if not path.is_file():
        return []
    versions = []
    for match in _CHANGELOG_HEADING.finditer(path.read_text(encoding="utf-8")):
        value = match.group(1).strip()
        if value.lower() != "unreleased":
            versions.append(value)
    return versions


def check_versioning(root: Path, package: str | None = None) -> dict[str, object]:
    """Check version consistency across the repository metadata files."""
    root = Path(root).resolve()
    checks: list[dict[str, str]] = []
    recorded = pyproject_version(root)
    checks.append(_check("versioning.pyproject", "required", bool(recorded), f"pyproject version: {recorded!r}"))
    checks.append(
        _check(
            "versioning.format",
            "required",
            is_valid_version(recorded),
            f"version {recorded!r} should be SemVer (X.Y.Z) or CalVer (YYYY.MM.DD[.N])",
        )
    )

    pkg_name, module_version = package_version(root, package)
    if pkg_name is not None:
        checks.append(
            _check(
                "versioning.package",
                "required",
                module_version == recorded,
                f"{pkg_name}.__version__={module_version!r} vs pyproject {recorded!r}",
            )
        )
    else:
        checks.append(_check("versioning.package", "recommended", False, "no src/<package>/__init__.py found"))

    cited = citation_version(root)
    checks.append(_check("versioning.citation", "required", cited == recorded, f"CITATION.cff version: {cited!r}"))
    fields = citation_fields(root)
    for key, present in fields.items():
        checks.append(_check(f"versioning.citation.{key}", "required", present, f"CITATION.cff field {key!r}"))

    versions = changelog_versions(root)
    newest = versions[0] if versions else None
    checks.append(
        _check(
            "versioning.changelog.latest",
            "required",
            newest == recorded,
            f"newest CHANGELOG release {newest!r} vs pyproject {recorded!r}",
        )
    )
    changelog_text = (root / "CHANGELOG.md").read_text(encoding="utf-8") if (root / "CHANGELOG.md").is_file() else ""
    checks.append(
        _check(
            "versioning.changelog.unreleased",
            "recommended",
            "## [Unreleased]" in changelog_text or "## Unreleased" in changelog_text,
            "CHANGELOG should keep an Unreleased section",
        )
    )

    ok = not any(item["status"] == "fail" for item in checks)
    return {"ok": ok, "version": recorded, "package": pkg_name, "checks": checks}
