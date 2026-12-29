// World chunk-key tests.
//
// Regression coverage for the canonical chunk key space: chunk (cx, cy, cz)
// is the world-space Cartesian cube [cx*CHUNK_SIZE, (cx+1)*CHUNK_SIZE).
// Every chunk-creation and lookup path must use these keys — quadray
// positions are converted with toCartesian() and floored via
// World::worldToChunkCoords() first. Chunk-local element keys are an
// implementation detail behind World::getBlock/setBlock and
// TetraChunk::worldToChunkSpace/chunkToWorldSpace.

#include "../src/core/world/World.h"
#include "../src/core/world/TetraChunk.h"
#include "../src/core/world/TerrainGenerator.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <set>
#include <unordered_map>
#include <vector>

using namespace QuadCraft;
namespace {

int failures = 0;

void expectTrue(bool condition, const char* what) {
    if (!condition) {
        std::printf("FAIL: %s\n", what);
        ++failures;
    }
}

void expectNear(float actual, float expected, float eps, const char* what) {
    if (!(std::fabs(actual - expected) <= eps)) {
        std::printf("FAIL: %s — expected %g, got %g\n", what,
                    static_cast<double>(expected), static_cast<double>(actual));
        ++failures;
    }
}

// generateChunksAround must key the generated chunk on the Cartesian grid.
// Center at Cartesian (5, 20, 5) is in chunk (0, 1, 0); the pre-unification
// quadray-a/b/c keying would have created chunk (1, 0, 0) instead.
void testGenerationUsesCartesianKeys() {
    World world;
    world.generateChunksAround(QuadCraft::Quadray::fromCartesian(QuadCraft::Vector3(5.0f, 20.0f, 5.0f)), 0);
    expectTrue(world.hasChunk(0, 1, 0), "radius-0 generation creates Cartesian chunk (0,1,0)");
    expectTrue(!world.hasChunk(1, 0, 0), "radius-0 generation does not create quadray-keyed chunk (1,0,0)");
}

// Radius-1 generation around the origin creates the center chunk plus its six
// Cartesian face neighbors (sphere cutoff), and nothing else.
void testGenerationRadiusOne() {
    World world;
    world.generateChunksAround(QuadCraft::Quadray::fromCartesian(QuadCraft::Vector3(0.0f, 0.0f, 0.0f)), 1);
    expectTrue(world.getChunks().size() == 7, "radius-1 generation creates 7 chunks (center + 6 neighbors)");
    expectTrue(world.hasChunk(0, 0, 0), "center chunk exists");
    expectTrue(world.hasChunk(1, 0, 0) && world.hasChunk(-1, 0, 0), "x neighbors exist");
    expectTrue(world.hasChunk(0, 1, 0) && world.hasChunk(0, -1, 0), "y neighbors exist");
    expectTrue(world.hasChunk(0, 0, 1) && world.hasChunk(0, 0, -1), "z neighbors exist");
    expectTrue(!world.hasChunk(1, 1, 0), "diagonal chunk outside radius not created");
}

// setBlock/getBlock must roundtrip through the world regardless of which
// Cartesian chunk the position falls in, and must not leak to other positions.
void testBlockRoundtrip() {
    World world;
    QuadCraft::Quadray p = QuadCraft::Quadray::fromCartesian(QuadCraft::Vector3(20.0f, 5.0f, 5.0f));
    world.setBlock(p, QuadCraft::Block::STONE_BLOCK);
    expectTrue(world.getBlock(p) == QuadCraft::Block::STONE_BLOCK, "set/get roundtrip at (20,5,5)");
    expectTrue(world.hasChunk(1, 0, 0), "setBlock created Cartesian chunk (1,0,0)");

    QuadCraft::Quadray q = QuadCraft::Quadray::fromCartesian(QuadCraft::Vector3(21.0f, 5.0f, 5.0f));
    // The adjacent position is itself a terrain sample. Compare it with an
    // unedited chunk instead of assuming everything except the edit is air.
    World terrain;
    terrain.getOrCreateChunk(1, 0, 0);
    expectTrue(terrain.getBlock(q) != Block::AIR_BLOCK && world.getBlock(q) == terrain.getBlock(q),
               "first edit keeps the surrounding terrain");
    const auto chunk = world.getChunk(1, 0, 0);
    const auto dirty = world.getDirtyChunks();
    expectTrue(chunk->isGenerated && dirty.size() == 1 && dirty.front() == chunk.get(),
               "first edit is eligible for meshing");
    world.markChunkAsClean(chunk);
    world.generateChunksAround(p, 0);
    expectTrue(world.getChunk(1, 0, 0) == chunk && !chunk->isDirty &&
               world.getBlock(p) == Block::STONE_BLOCK, "later loading preserves the edit");

    // Negative coordinates must floor correctly (chunk (-2,0,0) for x=-20).
    QuadCraft::Quadray n = QuadCraft::Quadray::fromCartesian(QuadCraft::Vector3(-20.0f, 5.0f, 5.0f));
    world.setBlock(n, QuadCraft::Block::DIRT_BLOCK);
    expectTrue(world.getBlock(n) == QuadCraft::Block::DIRT_BLOCK, "set/get roundtrip at (-20,5,5)");
    expectTrue(world.hasChunk(-2, 0, 0), "negative coordinates floor to chunk (-2,0,0)");
}

// The initial edit may also remove a procedural block. Terrain must be
// generated before the removal and must not overwrite it on the next load.
void testRemovalBeforeLoad() {
    World world;
    const auto point = Quadray::fromCartesian(Vector3(1, 1, 1));
    const auto nearby = Quadray::fromCartesian(Vector3(1.5f, 0.5f, 0.5f));
    expectTrue(world.getBlock(point) == Block::AIR_BLOCK && world.getChunks().empty(),
               "reading an absent chunk leaves it unloaded");
    world.setBlock(point, Block::AIR_BLOCK);
    world.getOrCreateChunk(0, 0, 0);
    expectTrue(world.getBlock(point) == Block::AIR_BLOCK && world.getBlock(nearby) != Block::AIR_BLOCK,
               "first removal leaves a hole in generated terrain");
}

using terrain_detail::Tetrahedron;

float determinant(const Vector3& a, const Vector3& b, const Vector3& c, const Vector3& d) {
    return (b - a).cross(c - a).dot(d - a);
}

// A supporting face of one tetrahedron must separate its interior from
// every vertex of the other. Touching a plane is allowed. The grid points
// below are small integers, so these determinants are exact in float.
bool separatedByFace(const Tetrahedron& a, const Tetrahedron& b) {
    for (int i = 0; i < 4; ++i) {
        const auto side = [&](const Vector3& point) {
            return determinant(a[(i + 1) % 4], a[(i + 2) % 4], a[(i + 3) % 4], point);
        };
        const float inside = side(a[i]);
        if (inside != 0 && std::all_of(b.begin(), b.end(), [&](const Vector3& p) {
                return inside * side(p) <= 0;
            })) {
            return true;
        }
    }
    return false;
}

using Triangle = std::vector<std::array<float, 3>>;

std::set<Triangle> boundaryTriangles(const std::array<int, 3>& cell, int axis, int plane) {
    std::set<Triangle> triangles;
    for (const auto& tetra : terrain_detail::splitCell(cell[0], cell[1], cell[2], 2.0f)) {
        Triangle triangle;
        for (const auto& v : tetra) {
            const std::array<float, 3> point = {v.x, v.y, v.z};
            if (point[axis] == 2 * plane) triangle.push_back(point);
        }
        if (triangle.size() == 3) {
            std::sort(triangle.begin(), triangle.end());
            triangles.insert(triangle);
        }
    }
    return triangles;
}

void testTerrainSplit() {
    for (int x : {-1, 0}) {
        const auto cell = terrain_detail::splitCell(x, 0, 0, 2.0f);
        float sixVolume = 0;
        for (std::size_t i = 0; i < cell.size(); ++i) {
            const auto& t = cell[i];
            for (const auto& v : t) {
                expectTrue((v.x == 2 * x || v.x == 2 * x + 2) &&
                           (v.y == 0 || v.y == 2) && (v.z == 0 || v.z == 2),
                           "all vertices are corners of this cell");
            }
            const float sixTetVolume = std::abs(determinant(t[0], t[1], t[2], t[3]));
            expectTrue(sixTetVolume > 0, "nondegenerate terrain tetrahedron");
            sixVolume += sixTetVolume;
            for (std::size_t j = 0; j < i; ++j) {
                expectTrue(separatedByFace(t, cell[j]) || separatedByFace(cell[j], t),
                           "tetrahedra have disjoint interiors");
            }
        }
        expectTrue(sixVolume == 6 * 8, "five tetrahedra fill a side-two cube");
    }

    // Compare complete triangles in world space, including signed chunk seams.
    for (int axis = 0; axis < 3; ++axis) {
        for (int plane : {-8, -1, 0, 1, 8}) {
            std::array<int, 3> cell{};
            cell[axis] = plane - 1;
            const auto left = boundaryTriangles(cell, axis, plane);
            ++cell[axis];
            const auto right = boundaryTriangles(cell, axis, plane);
            expectTrue(left.size() == 2 && left == right, "adjacent cells agree on both triangles");
        }
    }

    // Exercise generation and local-key storage, including both orientations.
    World world;
    world.getOrCreateChunk(0, 0, 0);
    for (const auto& point : {Vector3(1, 1, 1), Vector3(1.5f, 0.5f, 0.5f),
                              Vector3(0.5f, 1.5f, 0.5f), Vector3(0.5f, 0.5f, 1.5f),
                              Vector3(1.5f, 1.5f, 1.5f), Vector3(2.5f, 0.5f, 0.5f)}) {
        expectTrue(world.getBlock(Quadray::fromCartesian(point)) != Block::AIR_BLOCK,
                   "generated terrain contains the expected near-origin centroids");
    }
}

void testRegularElement() {
    const auto position = Quadray::fromCartesian(Vector3(3, 2, 1));
    const auto center = position.toCartesian();
    const TetrahedralElement element(position, Block::STONE_BLOCK);
    const auto vertices = element.getVertices();
    Vector3 mean;
    for (std::size_t i = 0; i < vertices.size(); ++i) {
        mean += vertices[i] / 4.0f;
        expectNear(vertices[i].distanceSquared(center), 0.25f, 1e-6f, "circumradius is one half");
        for (std::size_t j = 0; j < i; ++j) {
            expectNear(vertices[i].distanceSquared(vertices[j]), 2.0f / 3.0f, 1e-6f,
                       "all six squared edge lengths equal 2/3");
        }
    }
    expectNear(mean.distance(center), 0.0f, 1e-6f, "element is centered on its anchor");

    // The centroid of each face bisects the segment to its reflected sample.
    const auto faces = element.getFaces();
    const auto neighbors = TetraChunk(0, 0, 0).getNeighbors(position);
    for (std::size_t i = 0; i < faces.size(); ++i) {
        const auto& f = faces[i];
        const Vector3 centroid = (vertices[f[0]] + vertices[f[1]] + vertices[f[2]]) / 3.0f;
        const Vector3 midpoint = (center + neighbors[i].toCartesian()) / 2.0f;
        expectNear(midpoint.distance(centroid), 0.0f, 2e-6f, "neighbor reflects through its own face");
    }
}

// Chunk center must be the center of the chunk's Cartesian cube.
void testChunkCenter() {
    QuadCraft::TetraChunk chunk(1, 0, 0);
    QuadCraft::Vector3 c = chunk.getCenter();
    expectNear(c.x, 24.0f, 1e-4f, "chunk (1,0,0) center x");
    expectNear(c.y, 8.0f, 1e-4f, "chunk (1,0,0) center y");
    expectNear(c.z, 8.0f, 1e-4f, "chunk (1,0,0) center z");
}

// Local <-> world coordinate conversion must roundtrip inside the chunk.
void testLocalWorldRoundtrip() {
    QuadCraft::TetraChunk chunk(1, 0, 0);
    QuadCraft::Quadray p = QuadCraft::Quadray::fromCartesian(QuadCraft::Vector3(20.0f, 5.0f, 5.0f));
    QuadCraft::Quadray local = chunk.worldToChunkSpace(p);
    QuadCraft::Vector3 back = chunk.chunkToWorldSpace(local).toCartesian();
    expectNear(back.x, 20.0f, 1e-3f, "world->local->world x");
    expectNear(back.y, 5.0f, 1e-3f, "world->local->world y");
    expectNear(back.z, 5.0f, 1e-3f, "world->local->world z");
}

// Element keys quantize normalized components onto one epsilon grid, so
// QuadrayHash and QuadrayEqual agree and near-equal lookups find stored blocks.
void testQuadrayKeyHashEqualityContract() {
    QuadCraft::Quadray q1(1.0f, 0.0f, 0.0f, 0.0f);
    QuadCraft::Quadray q2(1.0f + 1e-6f, 0.0f, 0.0f, 0.0f);
    QuadCraft::Quadray q3(3.0f + 1e-6f, 2.0f, 2.0f, 2.0f); // q1 shifted by a common offset
    QuadCraft::Quadray other(2.0f, 0.0f, 0.0f, 0.0f);
    QuadCraft::QuadrayHash hash;
    QuadCraft::QuadrayEqual equal;

    expectTrue(equal(q1, q2), "near-equal quadrays compare equal");
    expectTrue(hash(q1) == hash(q2), "near-equal quadrays hash alike");
    expectTrue(equal(q1, q3), "common-offset equivalent quadrays compare equal");
    expectTrue(hash(q1) == hash(q3), "common-offset equivalent quadrays hash alike");
    expectTrue(!equal(q1, other), "distinct quadrays are not equal");

    std::unordered_map<QuadCraft::Quadray, int, QuadCraft::QuadrayHash, QuadCraft::QuadrayEqual> map;
    map[q1] = 42;
    auto foundNear = map.find(q2);
    expectTrue(foundNear != map.end(), "near-equal lookup finds inserted key");
    expectTrue(foundNear != map.end() && foundNear->second == 42, "near-equal lookup returns stored value");
    expectTrue(map.find(q3) != map.end(), "common-offset equivalent lookup finds inserted key");
    expectTrue(map.find(other) == map.end(), "distinct key does not match stored entry");
}

// The high-altitude chunk unload boost scales the linear radius, not the
// squared distance: at height >= 150 the radius is 2 * CHUNK_UNLOAD_DISTANCE.
void testHighAltitudeUnloadRadius() {
    const QuadCraft::Quadray high = QuadCraft::Quadray::fromCartesian(QuadCraft::Vector3(0.0f, 150.0f, 0.0f));
    const QuadCraft::Quadray ground = QuadCraft::Quadray::fromCartesian(QuadCraft::Vector3(0.0f, 0.0f, 0.0f));

    // Chunk (12,0,0) center is (200,8,8): ~245 units from (0,150,0), inside the
    // boosted 256-unit radius but outside the 128-unit base radius.
    World highWorld;
    highWorld.getChunk(12, 0, 0);
    for (int i = 0; i < 10; ++i) {
        highWorld.updateChunks(high);
    }
    expectTrue(highWorld.hasChunk(12, 0, 0), "chunk ~245 units away stays loaded at height 150");

    // Chunk (13,0,0) center is (216,8,8): ~259 units away, beyond the boosted radius.
    highWorld.getChunk(13, 0, 0);
    highWorld.updateChunks(high);
    expectTrue(!highWorld.hasChunk(13, 0, 0), "chunk beyond 2x unload radius unloads at height 150");

    World groundWorld;
    groundWorld.getChunk(12, 0, 0);
    groundWorld.updateChunks(ground);
    expectTrue(!groundWorld.hasChunk(12, 0, 0), "chunk ~245 units away unloads at ground level");
}

} // namespace

int main() {
    testGenerationUsesCartesianKeys();
    testGenerationRadiusOne();
    testBlockRoundtrip();
    testRemovalBeforeLoad();
    testTerrainSplit();
    testRegularElement();
    testChunkCenter();
    testLocalWorldRoundtrip();
    testQuadrayKeyHashEqualityContract();
    testHighAltitudeUnloadRadius();

    if (failures != 0) {
        std::printf("%d check(s) failed\n", failures);
        return 1;
    }
    std::printf("world_chunk_test: all checks passed\n");
    return 0;
}
