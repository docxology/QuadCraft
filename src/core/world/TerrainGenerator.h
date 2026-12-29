#pragma once

#include <array>
#include <cmath>
#include "TetraChunk.h"
#include "World.h"

namespace QuadCraft {

namespace terrain_detail {

using Tetrahedron = std::array<Vector3, 4>;

// Integer cell coordinates are global, including across negative chunk boundaries.
inline std::array<Tetrahedron, 5> splitCell(int x, int y, int z, float size) {
    // Use the even-parity lattice vertices for the central tetrahedron. Each
    // square face then has the same diagonal from either neighboring cell.
    const bool odd = (x % 2 + y % 2 + z % 2) % 2 != 0;
    std::array<Vector3, 8> v;
    for (int i = 0; i < 8; ++i) {
        // Bits 0, 1 and 2 select the high x, y and z ends respectively.
        // Complementing all three bits interchanges local parity classes.
        v[odd ? 7 - i : i] = Vector3((x + (i & 1)) * size,
                                     (y + ((i >> 1) & 1)) * size,
                                     (z + ((i >> 2) & 1)) * size);
    }
    return {{
        {v[0], v[3], v[5], v[6]}, // central tetrahedron, volume size^3 / 3
        {v[1], v[0], v[3], v[5]}, // four corners, each volume size^3 / 6
        {v[2], v[0], v[3], v[6]},
        {v[4], v[0], v[5], v[6]},
        {v[7], v[3], v[5], v[6]}
    }};
}

} // namespace terrain_detail

class TerrainGenerator {
public:
    TerrainGenerator() {
        // Initialize noise parameters
        terrainNoiseScale = 0.02f;
        terrainNoiseAmplitude = 32.0f;
        caveNoiseScale = 0.1f;
        caveThreshold = 0.7f;
        
        // Initialize octave parameters
        octaves = 4;
        persistence = 0.5f;
        lacunarity = 2.0f;
    }
    
    // Generate terrain for a given chunk
    void generateChunk(TetraChunk& chunk) {
        constexpr int resolution = 8;
        constexpr float size = static_cast<float>(TetraChunk::CHUNK_SIZE) / resolution;
        for (int x = 0; x < resolution; ++x) {
            for (int y = 0; y < resolution; ++y) {
                for (int z = 0; z < resolution; ++z) {
                    generateTetraElements(chunk, chunk.chunkX * resolution + x,
                                          chunk.chunkY * resolution + y,
                                          chunk.chunkZ * resolution + z, size);
                }
            }
        }

        // Mark the chunk as generated
        chunk.isGenerated = true;
    }
    
private:
    void generateTetraElements(TetraChunk& chunk, int x, int y, int z, float size) {
        for (const auto& tetra : terrain_detail::splitCell(x, y, z, size)) {
            const Vector3 center = (tetra[0] + tetra[1] + tetra[2] + tetra[3]) / 4.0f;

            // Determine the block type based on noise and height
            Block::BlockID blockId = determineBlockType(center);
            
            if (blockId != Block::AIR_BLOCK) {
                // Convert to quadray coordinates
                Quadray quadPos = Quadray::fromCartesian(center);
                
                // Convert to local chunk coordinates
                Quadray localPos = chunk.worldToChunkSpace(quadPos);
                
                // Set the block
                chunk.setBlock(localPos, blockId);
            }
        }
    }
    
    // Determine the block type at a given position based on noise
    Block::BlockID determineBlockType(const Vector3& pos) {
        // Basic height map with multiple octaves for more natural terrain
        float baseHeight = terrainNoiseAmplitude * fractalNoise(
            pos.x * terrainNoiseScale, 
            0.0f,
            pos.z * terrainNoiseScale,
            octaves, persistence, lacunarity
        );
        
        // Add some mountains
        float mountainNoise = fractalNoise(
            pos.x * terrainNoiseScale * 0.5f,
            0.0f,
            pos.z * terrainNoiseScale * 0.5f,
            octaves, persistence, lacunarity
        );
        
        // Boost mountain height exponentially
        float mountainFactor = std::max(0.0f, mountainNoise - 0.3f) * 2.0f;
        float mountainHeight = 20.0f * mountainFactor * mountainFactor;
        
        // Combine base terrain with mountains
        float finalHeight = baseHeight + mountainHeight;
        
        // Cave noise (3D)
        float caveNoise = fractalNoise(
            pos.x * caveNoiseScale,
            pos.y * caveNoiseScale,
            pos.z * caveNoiseScale,
            3, 0.5f, 2.0f
        );
        
        // Ore veins noise
        float oreNoise = fractalNoise(
            pos.x * 0.2f,
            pos.y * 0.2f,
            pos.z * 0.2f,
            2, 0.5f, 2.0f
        );
        
        // Determine block type based on height and noise
        if (pos.y < finalHeight) {
            // Underground
            if (caveNoise > caveThreshold) {
                // Cave
                return Block::AIR_BLOCK;
            } else if (pos.y > finalHeight - 1) {
                // Surface layer
                if (finalHeight < 5) {
                    // Sand at water level
                    return Block::SAND_BLOCK;
                } else {
                    // Grass elsewhere
                    return Block::GRASS_BLOCK;
                }
            } else if (pos.y > finalHeight - 4) {
                // Sub-surface layer
                return Block::DIRT_BLOCK;
            } else {
                // Deep underground
                // Check for ores
                if (oreNoise > 0.8f && pos.y < 20) {
                    return Block::ORE_BLOCK;
                } else {
                    return Block::STONE_BLOCK;
                }
            }
        } else if (pos.y < 5) {
            // Water level
            return Block::WATER_BLOCK;
        }
        
        // Above ground
        return Block::AIR_BLOCK;
    }
    
    // Simple Perlin noise implementation
    float simplexNoise(float x, float y, float z) {
        // This is a simplified noise function
        // In a real implementation, you would use a library like FastNoise
        
        // Combine multiple sine waves at different frequencies
        float noise = 0.0f;
        noise += std::sin(x * 1.0f + y * 0.5f) * 0.5f;
        noise += std::sin(y * 0.75f + z * 0.25f) * 0.25f;
        noise += std::sin(z * 0.8f + x * 0.3f) * 0.125f;
        noise += std::sin((x + y + z) * 0.5f) * 0.125f;
        
        // Normalize to range -1 to 1
        noise = noise / (0.5f + 0.25f + 0.125f + 0.125f);
        
        return noise;
    }
    
    // Fractal noise (multiple octaves)
    float fractalNoise(float x, float y, float z, int octaves, float persistence, float lacunarity) {
        float total = 0.0f;
        float frequency = 1.0f;
        float amplitude = 1.0f;
        float maxValue = 0.0f;  // Used for normalizing result to 0.0 - 1.0
        
        for (int i = 0; i < octaves; i++) {
            total += simplexNoise(x * frequency, y * frequency, z * frequency) * amplitude;
            
            maxValue += amplitude;
            
            amplitude *= persistence;
            frequency *= lacunarity;
        }
        
        // Normalize to 0.0 - 1.0
        total = total / maxValue;
        
        // Convert to range 0.0 - 1.0
        return (total + 1.0f) * 0.5f;
    }
    
    float terrainNoiseScale;
    float terrainNoiseAmplitude;
    float caveNoiseScale;
    float caveThreshold;
    
    // Fractal noise parameters
    int octaves;
    float persistence;
    float lacunarity;
};

} // namespace QuadCraft 