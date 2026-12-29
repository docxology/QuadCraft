# Native sparse chunks and procedural terrain limits

[World.h](World.h) maps Cartesian integer chunk triples to `shared_ptr<TetraChunk>`. Chunk coordinates use floor division, including negative positions; `TetraChunk::CHUNK_SIZE` is 16 Cartesian units. Local element keys are normalized quadrays, not global chunk indices.

`World::getBlock/setBlock` convert world quadrays to chunk-local coordinates; `getOrCreateChunk`, `generateChunksAround`, `updateChunks`, `getDirtyChunks` and dirty marking manage the synchronous lifecycle. `TetraChunk::generate()` clears and regenerates procedural contents. Chunk unload/recreation is not persistent storage. See [canonical chunk lifecycle](../../../docs/development/chunk_system.md).

[TerrainGenerator.h](TerrainGenerator.h) samples an 8×8×8 Cartesian grid per chunk, derives five candidate centers per cell and chooses air/stone/dirt/grass/sand/water/ore with deterministic sine-based multioctave functions. Despite helper names/comments, this is not a seeded Perlin/simplex library or a biome system.

[TetrahedralElement.h](TetrahedralElement.h) stores position/material and builds a regular display tetrahedron of circumradius 0.5. The [sampling subdivision](../../../docs/mathematics/tetrahedral_geometry.md#terrain-cell-subdivision) supplies the anchors. `TetraChunk::getNeighbors` reflects the anchor across each display face for visibility queries. Block flags are material metadata, not fluid dynamics or rigid-body simulation. Chunk-local element keys are normalized quadrays quantized onto a shared `1e-5` grid; `QuadrayHash` and `QuadrayEqual` use that same key so `unordered_map` lookups agree for near-equal and gauge-shifted positions.
