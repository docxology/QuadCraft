"""Command-line tests for the repository manuscript renderer."""

import json
import subprocess
import sys
import tempfile
import unittest
from importlib.util import find_spec
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


@unittest.skipUnless(find_spec("yaml") is not None, "manuscript CLI requires PyYAML")
class ManuscriptRenderTests(unittest.TestCase):
    def test_render_rejects_unsupported_formats_before_writing(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            output_dir = Path(temp_dir) / "rendered"
            result = subprocess.run(
                [
                    sys.executable,
                    str(ROOT / "scripts/render_manuscript.py"),
                    "--formats",
                    "md,hmtl",
                    "--output-dir",
                    str(output_dir),
                ],
                cwd=ROOT,
                capture_output=True,
                text=True,
                check=False,
            )

            self.assertEqual(result.returncode, 2, result.stderr)
            self.assertIn("unsupported manuscript formats: hmtl", result.stderr)
            self.assertFalse(result.stdout)
            self.assertFalse(output_dir.exists())

    def test_check_rejects_stale_config_and_bibliography(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            manuscript = root / "docs" / "manuscript"
            manuscript.mkdir(parents=True)
            config = manuscript / "config.yaml"
            initial_config = (
                "paper:\n  title: Original title\n  version: '1'\n"
                "authors:\n  - name: Example Author\nfiles:\n  - section.md\n"
            )
            config.write_text(initial_config, encoding="utf-8")
            bibliography = manuscript / "references.bib"
            bibliography.write_text("@misc{example, title={Original Source}}\n", encoding="utf-8")
            (manuscript / "README.md").write_text("# Manuscript sources\n", encoding="utf-8")
            (manuscript / "section.md").write_text("# Section\n\nExample text.\n", encoding="utf-8")
            command = [sys.executable, str(ROOT / "scripts/render_manuscript.py"), "--root", str(root)]

            def run(*args: str) -> subprocess.CompletedProcess[str]:
                return subprocess.run(
                    [*command, *args], cwd=ROOT, capture_output=True, text=True, check=False
                )

            rendered = run("--formats", "md")
            self.assertEqual(rendered.returncode, 0, rendered.stderr)
            checked = run("--check")
            self.assertEqual(checked.returncode, 0, checked.stdout + checked.stderr)

            for path, updated, key in (
                (config, initial_config.replace("Original title", "Revised title"), "config"),
                (bibliography, "@misc{example, title={Revised Source}}\n", "bibliography"),
            ):
                with self.subTest(input=path.name):
                    path.write_text(updated, encoding="utf-8")
                    checked = run("--check")
                    self.assertEqual(checked.returncode, 1, checked.stdout + checked.stderr)
                    self.assertIn(f"[FAIL] manuscript.render.{key}: {path.name}", checked.stdout)
                    self.assertIn("[PASS] manuscript.render.sources", checked.stdout)
                    self.assertIn("[PASS] manuscript.render.outputs", checked.stdout)

                    rendered = run("--formats", "md")
                    self.assertEqual(rendered.returncode, 0, rendered.stderr)
                    checked = run("--check")
                    self.assertEqual(checked.returncode, 0, checked.stdout + checked.stderr)

    def test_check_rejects_manifests_without_digest_maps(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            output_dir = Path(temp_dir)
            command = [
                sys.executable,
                str(ROOT / "scripts/render_manuscript.py"),
                "--output-dir",
                str(output_dir),
            ]
            rendered = subprocess.run(
                [*command, "--formats", "md"], cwd=ROOT, capture_output=True, text=True, check=False
            )
            self.assertEqual(rendered.returncode, 0, rendered.stderr)
            manifest_path = output_dir / "render_manifest.json"
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

            for invalid, detail in (
                ([], "expected an object"),
                ({key: value for key, value in manifest.items() if key != "sources"}, "sources"),
                ({**manifest, "sources": {}}, "sources"),
                ({**manifest, "outputs": {}}, "outputs"),
                ({**manifest, "outputs": ["_combined_manuscript.md"]}, "outputs"),
            ):
                with self.subTest(detail=detail, manifest=invalid):
                    manifest_path.write_text(json.dumps(invalid), encoding="utf-8")
                    checked = subprocess.run(
                        [*command, "--check"], cwd=ROOT, capture_output=True, text=True, check=False
                    )
                    self.assertEqual(checked.returncode, 1, checked.stdout + checked.stderr)
                    self.assertIn("[FAIL] manuscript.render.manifest: invalid manifest", checked.stdout)
                    self.assertIn(detail, checked.stdout)
                    self.assertFalse(checked.stderr)
