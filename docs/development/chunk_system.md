# Cartesian chunk keys and local quadray block storage

[Development index](README.md) · [Native API](api_reference.md) · [Architecture](architecture.md)

## Coordinate spaces

[`World.h`](../../src/core/world/World.h) uses `(chunkX, chunkY, chunkZ)` Cartesian grid indices. With `TetraChunk::CHUNK_SIZE = 16`, chunk `(cx,cy,cz)` covers `[16cx,16(cx+1))` on x and corresponding y/z intervals. `worldToChunkCoords()` uses `floor`, including negative coordinates: Cartesian x = -20 belongs to chunk x = -2.

`World::getBlock/setBlock` accept a **world quadray**, embed it in Cartesian space, select the chunk, then call `worldToChunkSpace()`. That method subtracts the Cartesian chunk origin and converts back to a **local quadray**. Do not pass world positions directly to `TetraChunk::setBlock`.

[`ChunkMesher.cpp`](../../src/render/mesh/ChunkMesher.cpp) performs the reverse offset when emitting vertices. Its output is world-space geometry drawn with an identity model matrix. Chunks are Cartesian cubes containing tetrahedral elements, not tetrahedron-shaped chunk regions.

## Creation is not generation

| Operation | Behavior |
|---|---|
| `World::getChunk(cx,cy,cz)` | Returns existing storage or inserts an empty `TetraChunk` |
| `World::getOrCreateChunk(cx,cy,cz)` | Returns existing storage unchanged; a newly inserted chunk calls `generate()` |
| `World::getBlock(q)` | Does not create chunks; absent chunk/element reads as air |
| `World::setBlock(q,id)` | Uses `getOrCreateChunk` to generate missing terrain before applying the edit, including an air assignment |
| `TetraChunk::generate()` | Clears existing elements, calls the terrain generator, marks generated/dirty |

The first world edit in an unloaded chunk leaves it generated and dirty. Later loading reuses that chunk with its edits intact. Direct `getChunk` callers can still allocate empty storage for manual use. Calling `generate()` explicitly clears existing edits, and unloading discards the chunk.

## Storage and numeric limits

[`TetraChunk.h`](../../src/core/world/TetraChunk.h) stores non-air `TetrahedralElement` values in an `unordered_map`; setting air erases an element. Both hashing and equality normalize the quadray and quantize its components onto a shared `1e-5` grid, so equal keys hash alike. This is not an integer-lattice occupancy scheme, and do not promise that arbitrarily nearby floating samples identify the same block: values straddling a rounding boundary can still differ.

[`TerrainGenerator.h`](../../src/core/world/TerrainGenerator.h) splits each of the 8×8×8 sample cubes into [five tetrahedra with matching face diagonals](../mathematics/tetrahedral_geometry.md#terrain-cell-subdivision). Its multioctave sine field selects a material at each centroid. Only non-air anchors and block IDs are stored. The renderer builds a separate regular tetrahedron at each stored anchor.

## Dirty meshes and boundaries

`setBlock` marks only its edited chunk dirty. `getDirtyChunks()` returns generated dirty chunks; [`Game::updateChunkMeshes`](../../src/game/Game.cpp) rebuilds up to fifteen per update, caches meshes by key and clears their dirty flags. Camera-only motion does not invalidate world-space meshes. Newly loaded/generated chunks still require meshing; the dirty collection is not distance-sorted.

`TetraChunk::getNeighbors()` reflects the center across each face in `getFaces()` order. The mesher uses the same triangle order to query `World::getBlock` at those points, including across chunk boundaries. `updateNeighborChunks(World&)` marks six Cartesian neighbor chunks dirty, but `World::setBlock` does not call it automatically. **Neighbor boundary faces can remain stale after an edit until explicit invalidation or reload.** These helpers do not establish watertight boundary meshing or complete neighbor invalidation.

## Loading and unloading

`generateChunksAround` visits integer offsets inside an approximate sphere and increases radius with distance from the origin. `updateChunks` requests the configured generation radius and removes at most five distant non-visible chunks per call, with a height-dependent distance threshold. `Game::update()` owns this loading/unloading and evicts meshes whose chunks disappeared while its GL context is live; rendering does not initiate loading. Generation and meshing are synchronous. No chunk job scheduler, serialization/compression store, lighting engine or multi-resolution LOD system exists.

[`tests/world_chunk_test.cpp`](../../tests/world_chunk_test.cpp) covers Cartesian routing, first edits before loading, local/world conversions, the terrain subdivision and the regular display geometry. It is not a rendering, performance or exhaustive topology test. [Verification commands](testing_guide.md) include the graphics-free target.

## Design considerations, not implemented APIs

A future streaming system would need explicit ownership of generation versus edits, canonical numeric cell keys, complete neighbor invalidation, coordinated mesh lifetime and durable storage before asynchronous loading could be safe. These are design constraints, not available `ChunkManager`, serializer or event classes.
