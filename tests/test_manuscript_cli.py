"""Command-line tests for the repository manuscript renderer."""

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
