#pragma once

#include <array>
#include <cmath>
#include "../coordinate/Quadray.h"
#include "Block.h"

namespace QuadCraft {

class TetrahedralElement {
public:
    // The position in quadray coordinates (normalized)
    Quadray position;
    
    // The block type of this element
    Block::BlockID blockId;
    
    TetrahedralElement() : blockId(Block::AIR_BLOCK) {}
    
    TetrahedralElement(const Quadray& pos, Block::BlockID id)
        : position(pos.normalized()), blockId(id) {}
    
    // Check if this element is solid
    bool isSolid(const BlockRegistry& registry) const {
        return registry.getBlock(blockId).solid;
    }
    
    // Check if this element is transparent
    bool isTransparent(const BlockRegistry& registry) const {
        return registry.getBlock(blockId).transparent;
    }
    
    // Check if this element is air
    bool isAir() const {
        return blockId == Block::AIR_BLOCK;
    }
    
    // Get the four vertices of this tetrahedron in Cartesian space
    std::array<Vector3, 4> getVertices() const {
        const Vector3 center = position.toCartesian();
        constexpr float radius = 0.5f;
        constexpr float third = radius / 3.0f;
        constexpr float x = Quadray::ROOT2 * third;
        const float z = std::sqrt(6.0f) * third;

        // A regular tetrahedron with the base one third of the radius below the center.
        return {{
            center + Vector3(0, radius, 0),
            center + Vector3(2.0f * x, -third, 0),
            center + Vector3(-x, -third, z),
            center + Vector3(-x, -third, -z)
        }};
    }
    
    // Get the four faces of this tetrahedron (each face is a triangle)
    std::array<std::array<int, 3>, 4> getFaces() const {
        // Indices for the four triangular faces
        // Each face is defined by three vertex indices
        std::array<std::array<int, 3>, 4> faces = {{
            {0, 1, 2}, // Face 0
            {0, 2, 3}, // Face 1
            {0, 3, 1}, // Face 2
            {1, 3, 2}  // Face 3
        }};
        
        return faces;
    }
};

} // namespace QuadCraft 