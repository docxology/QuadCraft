# Manuscript rendering

Manuscript sources live in `docs/manuscript/`:

- `config.yaml` — paper title/version, authors, keywords/publication metadata, and ordered `files`
- `references.bib` — bibliography
- numbered section files listed in `files`
- `figures/` — figure assets or figure registry

Validate sources with `python scripts/render_manuscript.py --root . --validate-only`.
`scripts/render_manuscript.py --root . --formats md,html` renders `output/manuscript/` with a deterministic `render_manifest.json`; `--check` verifies sources and outputs against the manifest.

Rendered output belongs under `output/` and is never hand-edited. Repo-specific
production notes remain in `docs/manuscript/README.md`.
