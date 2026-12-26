import {
    Cartesian2,
    Cartographic,
    Color,
    ImageMaterialProperty,
    Rectangle,
} from "cesium";

import {
    generateHull,
    smoothGrid,
    interpolateToGrid,
    expandPolygon,
    isPointInPolygon,
} from "@/features/scene/lib/boundingPolygon.js";

// the depth at each position, from the first rangefinder sample at or after it
function aggregateDepth(bathymetry, positions) {
    const positionsWithDepth = [];
    let lastIndex = 0;
    for (let i = 0; i < positions.time_boot_ms.length; i++) {
        while (
            lastIndex < bathymetry.time_boot_ms.length - 1 &&
            bathymetry.time_boot_ms[lastIndex] < positions.time_boot_ms[i]
        ) {
            lastIndex++;
        }
        if (bathymetry.time_boot_ms[lastIndex] >= positions.time_boot_ms[i]) {
            positionsWithDepth.push({
                latitude: positions.Lat[i] * 1e-7,
                longitude: positions.Lng[i] * 1e-7,
                depth: bathymetry.Dist[lastIndex],
            });
        }
    }
    return positionsWithDepth;
}

function filterOutliers(pointsWithDepth) {
    const depths = pointsWithDepth.map((p) => p.depth).filter((d) => d > 0.1);
    if (depths.length === 0) return [];
    const mean = depths.reduce((a, b) => a + b, 0) / depths.length;
    const stdDev = Math.sqrt(
        depths.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / depths.length,
    );
    return pointsWithDepth.filter(
        (p) =>
            p.depth > 0.1 &&
            Math.abs(p.depth - mean) < 2.5 * stdDev &&
            p.latitude !== 0 &&
            p.longitude !== 0,
    );
}

function normalizeToGridSpace(points) {
    const minLat = Math.min(...points.map((p) => p.latitude));
    const maxLat = Math.max(...points.map((p) => p.latitude));
    const minLng = Math.min(...points.map((p) => p.longitude));
    const maxLng = Math.max(...points.map((p) => p.longitude));
    return points.map((p) => ({
        x: ((p.longitude - minLng) / (maxLng - minLng)) * 1000,
        y: ((p.latitude - minLat) / (maxLat - minLat)) * 1000,
        depth: p.depth,
    }));
}

function prepareGridAndHull(points, gridSize = 200, margin = 50) {
    const hull = generateHull(points);
    const expandedHull = expandPolygon(hull, margin);
    let grid = interpolateToGrid(points, gridSize);
    grid = smoothGrid(grid, 1);
    return { grid, expandedHull };
}

function getDepthRange(grid) {
    let min = Infinity;
    let max = -Infinity;
    grid.forEach((row) =>
        row.forEach((d) => {
            if (d !== null) {
                min = Math.min(min, d);
                max = Math.max(max, d);
            }
        }),
    );
    return { min, max };
}

function getDepthColor(depth, minDepth, maxDepth) {
    const norm = (depth - minDepth) / (maxDepth - minDepth);
    return {
        r: Math.floor(100 * (1 - norm)),
        g: Math.floor(149 * (1 - norm)),
        b: Math.floor(237 * (1 - norm * 0.5)),
    };
}

function setPixel(imageData, width, x, y, r, g, b, a = 255) {
    const idx = (y * width + x) * 4;
    imageData.data[idx] = r;
    imageData.data[idx + 1] = g;
    imageData.data[idx + 2] = b;
    imageData.data[idx + 3] = a;
}

function fillCellPixels(
    imageData,
    width,
    height,
    cellX,
    cellY,
    cellW,
    cellH,
    color,
    expandedHull,
) {
    for (let dx = 0; dx <= cellW; dx++) {
        for (let dy = 0; dy <= cellH; dy++) {
            const px = cellX + dx;
            const py = cellY + dy;
            const inside = isPointInPolygon(
                (px / width) * 1000,
                (py / height) * 1000,
                expandedHull,
            );
            if (inside) {
                setPixel(
                    imageData,
                    width,
                    px,
                    py,
                    color.r,
                    color.g,
                    color.b,
                    255,
                );
            } else {
                setPixel(imageData, width, px, py, 0, 0, 0, 0);
            }
        }
    }
}

function fillColoredPixels(
    ctx,
    width,
    height,
    grid,
    cellW,
    cellH,
    expandedHull,
    depthMin,
    depthMax,
) {
    const imageData = ctx.getImageData(0, 0, width, height);
    for (let i = 0; i < grid.length; i++) {
        for (let j = 0; j < grid[0].length; j++) {
            const depth = grid[i][j];
            if (depth === null) continue;
            const color = getDepthColor(depth, depthMin, depthMax);
            const cellX = Math.floor(i * cellW);
            const cellY = Math.floor(j * cellH);
            fillCellPixels(
                imageData,
                width,
                height,
                cellX,
                cellY,
                cellW,
                cellH,
                color,
                expandedHull,
            );
        }
    }
    ctx.putImageData(imageData, 0, 0);
}

function crossesThreshold(a, b, threshold) {
    return (
        (a < threshold && b >= threshold) || (a >= threshold && b < threshold)
    );
}

function drawContoursForLevel(ctx, grid, cellW, cellH, threshold) {
    for (let i = 0; i < grid.length - 1; i++) {
        for (let j = 0; j < grid[0].length - 1; j++) {
            const cell = [
                grid[i][j],
                grid[i + 1][j],
                grid[i + 1][j + 1],
                grid[i][j + 1],
            ];
            if (cell.includes(null)) continue;
            const x = i * cellW;
            const y = j * cellH;
            // neighbours along x cross the level: vertical segment between them
            if (crossesThreshold(cell[0], cell[1], threshold)) {
                ctx.moveTo(x + cellW, y);
                ctx.lineTo(x + cellW, y + cellH);
            }
            // neighbours along y cross the level: horizontal segment between them
            if (crossesThreshold(cell[0], cell[3], threshold)) {
                ctx.moveTo(x, y + cellH);
                ctx.lineTo(x + cellW, y + cellH);
            }
        }
    }
}

function drawContourLines(
    ctx,
    width,
    height,
    grid,
    cellW,
    cellH,
    depthMin,
    depthMax,
    contourLevels = 10,
) {
    ctx.save();
    ctx.strokeStyle = "rgba(0,0,0,0.2)";
    ctx.lineWidth = 0.5;
    for (let level = 0; level < contourLevels; level++) {
        const threshold =
            depthMin + (depthMax - depthMin) * (level / contourLevels);
        ctx.beginPath();
        drawContoursForLevel(ctx, grid, cellW, cellH, threshold);
        ctx.stroke();
    }
    ctx.restore();
}

function drawHullOutline(ctx, width, height, expandedHull) {
    ctx.beginPath();
    expandedHull.forEach((p, i) => {
        const x = (p.x / 1000) * width;
        const y = (p.y / 1000) * height;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = 2;
    ctx.stroke();
}

// the depths in color with contour lines, inside the outline of the points
function drawBathymetryCanvas(
    normalizedPoints,
    gridSize = 200,
    margin = 50,
    contourLevels = 10,
) {
    const { grid, expandedHull } = prepareGridAndHull(
        normalizedPoints,
        gridSize,
        margin,
    );
    const { min: depthMin, max: depthMax } = getDepthRange(grid);

    const width = 512;
    const height = 512;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const cellW = width / gridSize;
    const cellH = height / gridSize;

    fillColoredPixels(
        ctx,
        width,
        height,
        grid,
        cellW,
        cellH,
        expandedHull,
        depthMin,
        depthMax,
    );

    // Clip to hull for contour drawing
    ctx.save();
    ctx.beginPath();
    expandedHull.forEach((p, i) => {
        const x = (p.x / 1000) * width;
        const y = (p.y / 1000) * height;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.clip();
    drawContourLines(
        ctx,
        width,
        height,
        grid,
        cellW,
        cellH,
        depthMin,
        depthMax,
        contourLevels,
    );
    ctx.restore();

    drawHullOutline(ctx, width, height, expandedHull);

    return canvas;
}

// The Cesium entity with the bottom drawn under the track, or null without valid depths.
// rangefinder and positions are the log's RFND and POS messages.
export function bathymetryEntity(rangefinder, positions) {
    const points = filterOutliers(aggregateDepth(rangefinder, positions));
    if (points.length === 0) {
        return null;
    }
    return {
        rectangle: {
            coordinates: Rectangle.fromCartographicArray(
                points.map((p) =>
                    Cartographic.fromDegrees(p.longitude, p.latitude),
                ),
            ),
            material: new ImageMaterialProperty({
                image: drawBathymetryCanvas(normalizeToGridSpace(points)),
                transparent: true,
                repeat: new Cartesian2(1, -1),
                offset: new Cartesian2(0, 1),
            }),
            outline: true,
            outlineColor: Color.BLACK,
        },
    };
}
