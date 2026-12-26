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

const GRID_SIZE = 200; // cells at each side
const CANVAS_SIZE = 512; // pixels
const CONTOUR_LINES = 10;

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

function prepareGridAndHull(points, gridSize, margin = 50) {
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

function setPixel(imageData, x, y, { r, g, b }, alpha) {
    const idx = (y * imageData.width + x) * 4;
    imageData.data[idx] = r;
    imageData.data[idx + 1] = g;
    imageData.data[idx + 2] = b;
    imageData.data[idx + 3] = alpha;
}

const OUTSIDE = { r: 0, g: 0, b: 0 };

// from the grid's space (0 to 1000) to pixels and back
const toPixels = (value) => (value / 1000) * CANVAS_SIZE;
const fromPixels = (pixel) => (pixel / CANVAS_SIZE) * 1000;

// a cell of the grid, only inside the hull
function fillCell(imageData, [left, top], cellSize, color, hull) {
    for (let x = left; x <= left + cellSize; x++) {
        for (let y = top; y <= top + cellSize; y++) {
            if (isPointInPolygon(fromPixels(x), fromPixels(y), hull)) {
                setPixel(imageData, x, y, color, 255);
            } else {
                setPixel(imageData, x, y, OUTSIDE, 0);
            }
        }
    }
}

function fillDepths(ctx, { grid, cellSize, hull, min, max }) {
    const imageData = ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    for (const [i, column] of grid.entries()) {
        for (const [j, depth] of column.entries()) {
            if (depth === null) continue;
            const corner = [Math.floor(i * cellSize), Math.floor(j * cellSize)];
            const color = getDepthColor(depth, min, max);
            fillCell(imageData, corner, cellSize, color, hull);
        }
    }
    ctx.putImageData(imageData, 0, 0);
}

// the edges of a cell where the depth crosses the level: with the next one along x, and along y
function drawCellContour(ctx, { grid, cellSize }, [i, j], level) {
    const cell = [
        grid[i][j],
        grid[i + 1][j],
        grid[i + 1][j + 1],
        grid[i][j + 1],
    ];
    if (cell.includes(null)) {
        return;
    }
    const isAbove = (depth) => depth >= level;
    const x = i * cellSize;
    const y = j * cellSize;
    if (isAbove(cell[0]) !== isAbove(cell[1])) {
        ctx.moveTo(x + cellSize, y);
        ctx.lineTo(x + cellSize, y + cellSize);
    }
    if (isAbove(cell[0]) !== isAbove(cell[3])) {
        ctx.moveTo(x, y + cellSize);
        ctx.lineTo(x + cellSize, y + cellSize);
    }
}

function drawContourLines(ctx, bottom) {
    const { grid, min, max } = bottom;
    ctx.strokeStyle = "rgba(0,0,0,0.2)";
    ctx.lineWidth = 0.5;
    for (let line = 0; line < CONTOUR_LINES; line++) {
        const level = min + (max - min) * (line / CONTOUR_LINES);
        ctx.beginPath();
        for (let i = 0; i < grid.length - 1; i++) {
            for (let j = 0; j < grid[0].length - 1; j++) {
                drawCellContour(ctx, bottom, [i, j], level);
            }
        }
        ctx.stroke();
    }
}

function traceHull(ctx, hull) {
    ctx.beginPath();
    for (const { x, y } of hull) {
        // the first one only moves there
        ctx.lineTo(toPixels(x), toPixels(y));
    }
    ctx.closePath();
}

// the depths in color with contour lines, inside the outline of the points
function drawBathymetryCanvas(normalizedPoints) {
    const { grid, expandedHull: hull } = prepareGridAndHull(
        normalizedPoints,
        GRID_SIZE,
    );
    const bottom = {
        grid,
        hull,
        cellSize: CANVAS_SIZE / GRID_SIZE,
        ...getDepthRange(grid),
    };

    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_SIZE;
    canvas.height = CANVAS_SIZE;
    const ctx = canvas.getContext("2d");
    fillDepths(ctx, bottom);

    ctx.save();
    traceHull(ctx, hull);
    ctx.clip();
    drawContourLines(ctx, bottom);
    ctx.restore();

    traceHull(ctx, hull);
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = 2;
    ctx.stroke();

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
