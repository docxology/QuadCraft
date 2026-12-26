#!/usr/bin/env bash
# Convenience entry point for the docxology public-repository standard checks.
set -euo pipefail
cd "$(dirname "$0")"
PY="${PYTHON:-python3}"
cmd="${1:-all}"
case "$cmd" in
  validate)   "$PY" scripts/render_manuscript.py --root . --validate-only ;;
  manuscript) "$PY" scripts/render_manuscript.py --root . --check ;;
  api)        "$PY" scripts/build_api_docs.py --write ;;
  api-check)  "$PY" scripts/build_api_docs.py --check ;;
  version)    "$PY" scripts/check_versioning.py --root . ;;
  compliance) "$PY" scripts/check_compliance.py --root . ;;
  test)       python3 .github/scripts/check_doc_links.py && python3 games/run_games.py --validate && python3 games/run_games.py --test ;;
  all)
    "$PY" scripts/check_versioning.py --root .
    "$PY" scripts/build_api_docs.py --check
    "$PY" scripts/render_manuscript.py --root . --validate-only
    "$PY" scripts/check_compliance.py --root .
    ;;
  *) echo "unknown command: $cmd" >&2; exit 2 ;;
esac
