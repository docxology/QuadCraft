# Versioning and releases

The planned development version is `2026.12.29`. Use zero-padded
`YYYY.MM.DD` in [pyproject.toml](../../pyproject.toml),
[CITATION.cff](../../CITATION.cff), [CodeMeta](../../codemeta.json),
the [manuscript](../manuscript/config.yaml) version and the planned
[changelog](../../CHANGELOG.md) heading. Run
`python scripts/build_api_docs.py --write` to refresh the API index from
`pyproject.toml`. The manuscript date records this draft. Leave publication
status at `unreleased` and omit release dates and DOIs until assigned.

Only the [CMake project](../../CMakeLists.txt),
[private npm package](../../games/tests/browser/package.json) and both
root versions in its [lockfile](../../games/tests/browser/package-lock.json)
use numeric components without leading zeros. For example, `2027.01.02`
becomes `2027.1.2` in these build files, while `2027.12.20` stays
`2027.12.20`. Leave dependency versions and integrity hashes unchanged.

The [v0.6.0 source notes](../../CHANGELOG.md#v060--2026-11-09) record the
November 9, 2026 snapshot. The [December 26 standards record](../releases/v0.6.0.md)
documents adoption of the repository standard under the same version.
Preserve both dates and the original tag.

Before release, run the [verification checks](../verification.md), record
the confirmed publication details and add release notes under `docs/releases/`.
For an authorized release, set `publication.release_status` to `released`,
add `date-released` to the citation and change the planned heading to
`## [VERSION] - YYYY-MM-DD` with that date. Tag only with maintainer
authorization. Never move or delete tags or minted DOIs.
