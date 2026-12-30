"""Repository-standard conformance tests for QuadCraft."""

from datetime import date
import json
from pathlib import Path
import re
import tomllib

import yaml

ROOT = Path(__file__).resolve().parents[1]
VERSION = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))["project"]["version"]


def test_required_docs_exist() -> None:
    for rel in (
        "docs/README.md",
        "docs/documentation-index.md",
        "docs/repository-standard.md",
        "docs/verification.md",
        "docs/manuscript/README.md",
        "docs/manuscript/config.yaml",
        "docs/manuscript/references.bib",
        "docs/api/README.md",
        "docs/api/index.md",
        "CONTRIBUTING.md",
        "CHANGELOG.md",
        "CITATION.cff",
    ):
        assert (ROOT / rel).is_file(), rel
        assert (ROOT / rel).stat().st_size > 0, rel


def test_manuscript_declares_files_and_version() -> None:
    manuscript = ROOT / "docs/manuscript"
    config = yaml.safe_load((manuscript / "config.yaml").read_text(encoding="utf-8"))
    assert config["paper"]["version"] == VERSION
    files = config["files"]
    assert files and len(files) == len(set(files))
    assert {"00_abstract.md", "99_references.md"}.issubset(files)
    for name in files:
        section = (manuscript / name).read_text(encoding="utf-8")
        assert section.strip() and "{{" not in section, name


def test_version_alignment() -> None:
    citation = yaml.safe_load((ROOT / "CITATION.cff").read_text(encoding="utf-8"))
    code = json.loads((ROOT / "codemeta.json").read_text(encoding="utf-8"))
    assert citation["version"] == code["version"] == VERSION
    assert code["name"] == "QuadCraft"
    assert code["codeRepository"] == citation["repository-code"] == "https://github.com/docxology/QuadCraft"
    changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    latest = next(
        line for line in changelog.splitlines()
        if line.startswith("## ") and line != "## [Unreleased]"
    )
    config = yaml.safe_load((ROOT / "docs/manuscript/config.yaml").read_text(encoding="utf-8"))
    publication = config["publication"]
    if publication["release_status"] == "unreleased":
        assert latest == f"## [{VERSION}] (planned)"
        assert "date-released" not in citation and "doi" not in citation
        assert "datePublished" not in code and "doi" not in publication
    else:
        assert publication["release_status"] == "released"
        released = date.fromisoformat(str(citation["date-released"]))
        assert latest == f"## [{VERSION}] - {released}"


def _build_version_matches(calver: str, build: str) -> bool:
    if not re.fullmatch(r"[0-9]{4}\.[0-9]{2}\.[0-9]{2}", calver):
        return False
    try:
        stamp = date.fromisoformat(calver.replace(".", "-"))
    except ValueError:
        return False
    return build == f"{stamp.year}.{stamp.month}.{stamp.day}"


def test_calendar_build_mapping() -> None:
    assert _build_version_matches("2027.01.02", "2027.1.2")
    assert _build_version_matches("2027.12.20", "2027.12.20")
    assert not _build_version_matches("2027.02.29", "2027.2.29")
    assert not _build_version_matches("2027.1.2", "2027.1.2")
    assert not _build_version_matches("2027.01.02", "2027.01.02")
    assert not _build_version_matches("2027.01.02", "2027.1.3")


def test_build_versions() -> None:
    cmake = (ROOT / "CMakeLists.txt").read_text(encoding="utf-8")
    browser = ROOT / "games/tests/browser"
    package = json.loads((browser / "package.json").read_text(encoding="utf-8"))
    lock = json.loads((browser / "package-lock.json").read_text(encoding="utf-8"))
    assert package["private"] is True
    build = package["version"]
    assert _build_version_matches(VERSION, build)
    assert f"project(QuadCraft VERSION {build} LANGUAGES CXX)" in cmake.splitlines()
    assert lock["version"] == lock["packages"][""]["version"] == build
