"""Repository-standard conformance tests for QuadCraft."""

from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]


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
    text = (ROOT / "docs/manuscript/config.yaml").read_text(encoding="utf-8")
    assert "files:" in text
    assert "0.6.0" in text
    assert "{{" not in "".join(
        (ROOT / "docs/manuscript" / name).read_text(encoding="utf-8")
        for name in ("00_abstract.md", "99_references.md")
        if (ROOT / "docs/manuscript" / name).is_file()
    )


def test_version_alignment() -> None:
    assert "0.6.0" in (ROOT / "CITATION.cff").read_text(encoding="utf-8")
    changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    headings = [m.group(1) for m in re.finditer(r"^##\s+\[?([^\]\s]+)\]?", changelog, re.M) if m.group(1).lower() != "unreleased"]
    assert headings and headings[0] == "0.6.0"
