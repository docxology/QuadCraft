# Testing

Tests live under `tests/` and run with:

```bash
python3 .github/scripts/check_doc_links.py && python3 games/run_games.py --validate && python3 games/run_games.py --test
```

CI configuration: `.github/workflows/browser-tests.yml`, `.github/workflows/doc-links.yml`, `.github/workflows/games-tests.yml`, `.github/workflows/native-build.yml`. The suite is deterministic and offline; tests use real
files or temporary fixtures and avoid mocking conformance-critical behavior.
The repository-standard checks in `../verification.md` accompany the domain
test suite.
