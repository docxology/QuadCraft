# Verification — QuadCraft

Run these checks from a clean checkout (`v0.6.0`):

```bash
python3 -m pip install pyyaml pytest
python3 .github/scripts/check_doc_links.py && python3 games/run_games.py --validate && python3 games/run_games.py --test
python scripts/check_versioning.py --root .
python scripts/build_api_docs.py --check
python scripts/render_manuscript.py --root . --validate-only
python scripts/check_compliance.py --root .
```

| Surface | Verified by |
| --- | --- |
| Repository tests | `python3 .github/scripts/check_doc_links.py && python3 games/run_games.py --validate && python3 games/run_games.py --test` |
| CI workflows | `.github/workflows/browser-tests.yml`, `.github/workflows/doc-links.yml`, `.github/workflows/games-tests.yml`, `.github/workflows/native-build.yml` |
| Manuscript sources | `python scripts/render_manuscript.py --root . --validate-only` (and render/check when applicable) |
| API docs freshness | `python scripts/build_api_docs.py --check` |
| Version consistency | `python scripts/check_versioning.py --root .` |
| Standard conformance | `python scripts/check_compliance.py --root .` |

## What this proves

The checks establish that the code tests pass in the documented environment,
that `docs/manuscript/` sources are complete and have no unresolved
placeholders, that `docs/api/index.md` matches the generated source index,
that version `0.6.0` agrees across package metadata, citation, and
changelog, and that all required docxology public-repository standard surfaces
exist. They do not independently validate scientific claims or external
services; repository-specific evidence and limitations live in `docs/` and the
manuscript.
