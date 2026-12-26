import { readdirSync, readFileSync } from "node:fs";
import { Cartesian3, Matrix3, Matrix4, Quaternion } from "cesium";

const FOLDER = "src/assets/models";

// the meshes of a model, each with its matrix in the scene
function meshesOf(file) {
    const glb = readFileSync(`${FOLDER}/${file}`);
    const gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
    const meshes = [];
    const visit = (index, parent) => {
        const node = gltf.nodes[index];
        const local = node.matrix
            ? Matrix4.fromArray(node.matrix)
            : Matrix4.fromTranslationQuaternionRotationScale(
                  new Cartesian3(...(node.translation ?? [0, 0, 0])),
                  new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
                  new Cartesian3(...(node.scale ?? [1, 1, 1])),
              );
        const matrix = Matrix4.multiply(parent, local, new Matrix4());
        const primitives = gltf.meshes[node.mesh]?.primitives ?? [];
        if (primitives.length > 0) {
            const positions = primitives.map(
                ({ attributes }) => gltf.accessors[attributes.POSITION],
            );
            meshes.push({ name: node.name, positions, matrix });
        }
        for (const child of node.children ?? []) {
            visit(child, matrix);
        }
    };
    for (const root of gltf.scenes[gltf.scene ?? 0].nodes) {
        visit(root, Matrix4.IDENTITY);
    }
    return meshes;
}

// width (X), height (Y) and length (Z) in meters, from the bounds each mesh declares
function size(file) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];

    const include = ({ min: a, max: b, normalized, componentType }, matrix) => {
        // meshopt's positions are normalized integers of 16 bits
        const unit = normalized && componentType === 5122 ? 32767 : 1;
        for (let corner = 0; corner < 8; corner++) {
            const point = [0, 1, 2].map(
                (axis) => ((corner >> axis) & 1 ? b : a)[axis] / unit,
            );
            const { x, y, z } = Matrix4.multiplyByPoint(
                matrix,
                new Cartesian3(...point),
                new Cartesian3(),
            );
            for (const [axis, value] of [x, y, z].entries()) {
                min[axis] = Math.min(min[axis], value);
                max[axis] = Math.max(max[axis], value);
            }
        }
    };
    for (const { positions, matrix } of meshesOf(file)) {
        for (const accessor of positions) {
            include(accessor, matrix);
        }
    }
    return min.map((value, axis) => max[axis] - value);
}

// width and length in meters: the maker's (BlueROV2, BlueBoat, TREX 700X with its rotor), or measured
// in the simulator's model or in the drone's own parts (see the folder's README)
const SIZES = {
    "boat-blueboat.glb": [0.93, 1.2],
    // 0.62 wide, but its bounds are those of its meshes before turning them 45 degrees
    "copter.glb": [0.82, 0.82],
    "heli-trex700.glb": [0.56, 1.73],
    "hexa-x-pollux.glb": [0.38, 0.37],
    "plane.glb": [2.04, 1.6],
    "qplane-quad-x-doosan.glb": [2.4, 1.4],
    "quad-plus.glb": [0.78, 0.78],
    // the same: 0.59 by 0.48, with the propellers turned
    "quad-x-iris.glb": [0.68, 0.76],
    "rover-r1.glb": [0.43, 0.46],
    "sub-bluerov.glb": [0.338, 0.457],
};

test("every vehicle model is as large as the real one", () => {
    const files = readdirSync(FOLDER).filter((name) => name.endsWith(".glb"));
    expect(files.sort()).toEqual(Object.keys(SIZES).sort());
    for (const [file, [width, length]] of Object.entries(SIZES)) {
        const [x, , z] = size(file);
        expect(Math.abs(x / width - 1), `width of ${file}: ${x}`).toBeLessThan(
            0.03,
        );
        expect(
            Math.abs(z / length - 1),
            `length of ${file}: ${z}`,
        ).toBeLessThan(0.03);
    }
});

// Cesium lights the double-sided materials of a mirrored node from the wrong side
test("no part of a vehicle model is mirrored", () => {
    for (const file of Object.keys(SIZES)) {
        const mirrored = meshesOf(file).filter(
            ({ matrix }) =>
                Matrix3.determinant(Matrix4.getMatrix3(matrix, new Matrix3())) <
                0,
        );
        expect(
            mirrored.map(({ name }) => name),
            file,
        ).toEqual([]);
    }
});
