# QuadCraft

<p align="center">
  <a href="https://github.com/docxology/QuadCraft/actions/workflows/browser-tests.yml"><img alt="browser-tests.yml workflow status on main" src="https://github.com/docxology/QuadCraft/actions/workflows/browser-tests.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue"></a>
</p>

Tetrahedral voxel and geometry experiments plus thirty browser games using quadray ideas.

## Status & Verification (agents: start here)

This development checkout contains three distinct runtime families:

| Runtime | What is implemented | Start here |
|---|---|---|
| Native C++17 | GLFW/OpenGL tetrahedral world prototype, generated chunks, colored faces, drone camera and sampled block interaction | [Native setup](docs/development/setup_guide.md) |
| Historical browser/server experiments | Canvas geometry, brushes, CCP ball columns, quaternion camera and experimental Var-tree/JSP synchronization | [JavaScript runtime map](docs/development/javascript_implementation.md) |
| Browser-game portfolio | Thirty game-specific boards/controllers/renderers sharing JavaScript helpers | [Games and contracts](docs/games.md), [catalog](games/GAMES_INDEX.md) |

These are not one production engine. Native ECS/rigid-body physics, plugin/mod loading, imported asset packs and authenticated authoritative multiplayer are not shipped systems. Historical design prose is not a usable SDK. [Architecture](docs/architecture.md) identifies actual ownership and boundaries.

Verification commands are documented in the [testing guide](docs/development/testing_guide.md); current runs are listed in the [workflow index](https://github.com/docxology/QuadCraft/actions). No frozen test/assertion total is a current status receipt. [The maintenance backlog](docs/archive/maintenance-backlog.md) retains dated maintenance history; [CHANGELOG.md](CHANGELOG.md#v060--2026-11-09) describes v0.6.0 source changes, not a passing CI or publication receipt. Immutable older release assets remain unchanged.

## Synergetics suite

QuadCraft is the interactive application member alongside
[QuadMath](https://github.com/docxology/QuadMath) (specification, exact mathematics and lattice algorithms) and
[symergetics](https://github.com/docxology/symergetics) (rational geometry, transformations and research workflows).
The [suite guide](https://github.com/docxology/symergetics/blob/main/docs/synergetics-suite.md)
documents the Y/Z exchange and scale difference between their Cartesian embeddings, observed interoperability outcomes and source-versus-package evidence. The coordinated source snapshot paired QuadMath 0.7.0, symergetics 1.4.0 and QuadCraft v0.6.0. See the [versioning guide](docs/guides/versioning-and-releases.md) for current development. Version metadata alone cannot establish publication or binary deployment. The projects share mathematical contracts, not a production cross-language game runtime.

## Overview

Physical quadrays use four coefficients for a **three-dimensional** point modulo a common additive offset. Raw four-index game slots may intentionally remain independent even when their projections coincide. A game's “4D” name does not imply four independent physical Euclidean axes.

The native prototype explores tetrahedral block geometry and multioctave procedural material selection. Its terrain noise is a deterministic sum of sine waves, not a seeded Perlin/simplex implementation. Its mesher emits tetrahedral faces, not a marching-tetrahedra isosurface.

## Selected gameplay: geometry, strategy, simulation and arcade

![Four actual Chromium gameplay captures: browser block editing, Hex moves after rotation, a reseeded Life board and Tetris after a hard drop. Sparse views use labeled center-detail crops.](docs/figures/gameplay/gallery.png)

These are exercised **browser Canvas** states, not native OpenGL screenshots or four independent physical dimensions. The [gallery guide](docs/games.md#selected-gameplay-gallery) links each game, source, original uncropped capture and recorded state. [Capture and composition commands](games/tests/browser/README.md#selected-gameplay-capture-and-composition) reuse the real Chromium gate's scenarios; the four-view capture is not the full thirty-game gate. [Provenance](docs/figures/gameplay/provenance.json) records browser/time/random controls, crop bounds and PNG hashes.

The [historical quadray-grid image](src/js/experiments/QuadrayGrid_2025-5-26-307pET.png) belongs to the HTML geometry experiments, a separate runtime.

## Building and Running

### Native graphical build

Requirements: C++17 compiler, CMake 3.16+, OpenGL, GLEW and GLFW3. Running needs a graphical session and an OpenGL 3.3 core context. From the repository root:

```sh
cmake -S . -B build -DQUADCRAFT_BUILD_GAME=ON -DCMAKE_BUILD_TYPE=Debug
cmake --build build
./build/bin/QuadCraft
```

Multi-configuration generators require the matching configuration option/path. `./build.sh` wraps the default build and launches; `./build.sh --no-run --test` runs **all configured** CTests, including real-GL tests when the game is ON. Linux without a display needs `xvfb-run -a ./build.sh --no-run --test`. The wrapper preserves cached CMake options. See [platform/dependency and CPU-only wrapper details](docs/development/setup_guide.md).

For a bounded real-frame capture:

```sh
./build/bin/QuadCraft --frames 24 --capture /tmp/quadcraft-application.ppm
```

`N` must be positive and capture requires `--frames`. A bounded run completes the requested frames or exits nonzero; early window closure and capture-write failures are errors. Slow synchronous loading may exceed one second but cannot silently shorten a bounded run. The top-down P6 PPM contains the final actual back buffer, not a synthetic scene. [Real-GL checks and artifacts](docs/development/testing_guide.md#real-opengl-rendering-and-framebuffer-artifacts) still require execution; no native graphical pass is asserted here.

### Headless core build

Coordinate, world, and camera tests run without OpenGL libraries or a display.
In a Bash shell at the repository root, configure the wrapper's `build/`
directory for CPU-only testing.

```sh
cmake -S . -B build -DQUADCRAFT_BUILD_GAME=OFF -DBUILD_TESTING=ON
./build.sh --no-run --test
```

The wrapper checks that CTest discovers at least one test. For separate build
directories and test filters, see the [native testing guide](docs/development/testing_guide.md#native-coordinate-world-and-camera-tests).

`QUADCRAFT_BUILD_GAME` defaults ON; `BUILD_TESTING` is independently controlled. A graphics-free pass does not establish native render/input correctness.

### Browser portfolio

No bundling is needed for ordinary play. Use Python 3.13 explicitly for these launcher/QA examples (the launcher syntax minimum is Python 3.10):

```sh
python3.13 games/run_games.py --list
python3.13 games/run_games.py --game chess doom life
python3.13 games/run_games.py --all --no-browser
python3.13 games/run_games.py --test
python3.13 games/run_games.py --validate
```

The launcher serves static HTTP on base port 8100 plus each catalog offset. Preserve the sibling `games/4d_generic/` directory; copying a game folder alone loses shared dependencies. HTTP is the portable recipe, especially for Doom's ES modules. These servers do not provide multiplayer. The shell convenience wrapper `./games/run.sh chess` chooses its own available interpreter.

### Real Chromium gate

The separate [browser gate](games/tests/browser/README.md) exercises actual game input/state/rendering and records screenshots/logs and real pointer-capture availability. Run from `games/tests/browser/`:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx --no-install playwright install --with-deps chromium
PYTHON=python3.13 npm test
```

Ordinary `run_games.py --test` runs Node/Python logic suites, not this Chromium package. Structural validation, logic tests and real-browser checks have different coverage.

## Controls

The following refer to native [`Input.h`](src/game/Input.h), not the historical browser experiment or every portfolio game:

- Arrow keys move the camera. Page Up ascends and Page Down descends, with or without mouse capture.
- With the mouse captured, WASD also moves the camera and Space ascends. Shift and Control adjust movement speed.
- Mouse look requires capture; wheel adjusts camera zoom.
- Left click captures the cursor when free; when captured, left/right block actions remove/place stone if the sampled ray finds a stored block.
- Tab toggles capture. Escape releases capture when captured and requests exit when free.
- F1 toggles wireframe; F2 toggles the coordinate overlay; F4 toggles diagnostic distance reporting.

Block picking uses sampled world-key queries rather than exact face intersection; visible-face selection is not guaranteed. Native movement has no terrain collision/gravity solver. For browser controls, use the selected game's own page and [portfolio documentation](docs/games.md).

## Architecture

```text
src/core/       native coordinates, world/chunks/materials, camera
src/game/       native lifecycle, GLFW input and embedded shader sources
src/render/     native face meshing, GL meshes and shader utilities
src/browser/   geometry experiments, including newer Var-tree page
src/js/        historical HTML and modular JavaScript experiments
src/server/    experimental Tomcat/JSP state merge
games/         thirty browser games, shared JS and Python launcher/QA
docs/          implementation guides, mathematics and explicit design context
```

The native world uses Cartesian integer chunk keys, local quadray element keys and world-space mesh vertices. [Chunk lifecycle](docs/development/chunk_system.md) explains creation/generation, dirty flags and numeric limits. The browser portfolio has its own board identity and time ownership.

## Implementation Details

Use the [actual C++ API reference](docs/development/api_reference.md) instead of copying historical class diagrams. [Portfolio contracts](docs/games.md) cover raw versus physical cells, twelve-contact versus raw eight-neighbor graphs, fixed update seconds, seeded streams and conservative transport. Conservative graph mixing is not symmetric-normalized heat.

The [manuscript](docs/manuscript/README.md) documents the native coordinate and chunk-routing fixture. The [documentation hub](docs/README.md) and [development index](docs/development/README.md) route to focused topics. [Source customization](docs/development/modding_guide.md) describes real extension points without inventing an installed mod SDK. [JSP synchronization](docs/development/multiplayer_system.md) describes its limited experiment, not a production service.

## License

Apache 2.0; see [LICENSE](LICENSE).

## Acknowledgments

Inspired by Minecraft, tetrahedral-mesh game research, and quadray/Synergetics work associated with R. Buckminster Fuller and Kirby Urner. Mathematical inspiration does not imply validation of every experimental geometry or gameplay claim.

<!-- docxology-public-standard -->
## Public-repository standard

This repository follows the docxology public-repository standard
([`docs/repository-standard.md`](docs/repository-standard.md)).

- **Documentation:** [`docs/README.md`](docs/README.md) · [`docs/documentation-index.md`](docs/documentation-index.md) · [`docs/verification.md`](docs/verification.md)
- **Guides:** [`docs/guides/getting-started.md`](docs/guides/getting-started.md) · [`docs/guides/testing.md`](docs/guides/testing.md) · [`docs/guides/manuscript-rendering.md`](docs/guides/manuscript-rendering.md) · [`docs/guides/versioning-and-releases.md`](docs/guides/versioning-and-releases.md)
- **Manuscript:** [`docs/manuscript/README.md`](docs/manuscript/README.md)
- **API reference:** [`docs/api/README.md`](docs/api/README.md)
- **Tests:** `python3 .github/scripts/check_doc_links.py && python3 games/run_games.py --validate && python3 games/run_games.py --test` (see [`tests/`](tests/) and CI under [`.github/workflows/`](.github/workflows/))
- **License:** see [`LICENSE`](LICENSE)
- **Citation:** see [`CITATION.cff`](CITATION.cff) and [`CHANGELOG.md`](CHANGELOG.md)

