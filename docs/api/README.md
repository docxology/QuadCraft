# Geometry and game-helper API index

Choose the interface for the runtime that owns the values. The linked
references define the signatures, units, and implementation details.

| Task | Entry point | Contract |
| --- | --- | --- |
| Convert a native Cartesian point or measure a native distance | [C++ `Quadray` and `Vector3`](../development/api_reference.md#coordinates-and-units) | Native conversion takes a `Vector3` value. |
| Convert coordinates or find physical neighbors in a portfolio page | [Shared `Quadray` and `GridUtils`](../portfolio/tooling/shared_modules_reference.md#quadray-and-gridutils) | Browser conversion takes scalar XYZ arguments. Coordinate conversion represents a physical point. |
| Store and look up board positions | [Raw labels and physical graphs](../games.md#raw-labels-and-physical-graphs) | Preserve the identity rules of the board's key space. Shared raw keys and normalized physical neighbors serve different callers. |
| Schedule rendering or fixed-step updates for a portfolio controller | [`GameLoop` and `BaseGame`](../portfolio/tooling/shared_modules_reference.md#gameloop-and-basegame) | Read the update and render callback contracts before passing timing values into game logic. |

Portfolio pages select their classic-script dependencies in
[load order](../portfolio/tooling/shared_modules_reference.md#load-order).
The [shared Node geometry tests](../../games/4d_generic/tests/README.md)
load the coordinate module through its CommonJS export. For an isolated
calculation from the repository root, use the same entry point:

```js
const { Quadray } = require("./games/4d_generic/quadray.js");
const position = Quadray.fromCartesian(1, 2, 3);
const { x, y, z } = position.toCartesian();
console.log(x, y, z);
```

The [native graphics-free tests](../development/testing_guide.md#native-coordinate-world-and-camera-tests)
exercise coordinate conversion, chunk routing and camera calculations.
The [manuscript probe](../manuscript/README.md#build-the-manuscript)
records native routing outputs and feeds the figure generator. Use the
[real-browser verification guide](../development/testing_guide.md#real-chromium-input-and-rendering-gate)
for actual page input and rendering evidence.
