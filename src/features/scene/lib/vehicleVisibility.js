import {
    BoundingSphere,
    BoundingSphereState,
    Cartesian3,
    Color,
    DirectionalLight,
    SceneTransforms,
    SunLight,
} from "cesium";
import { readPixels } from "./pixelReader";

// The outline is checked against what surrounds the vehicle on screen about once a second
const OUTLINE_SIZE = 2; // pixels
const CHECK_INTERVAL_MS = 1000;
// the background is sampled in a ring this far outside the vehicle (CSS pixels)
const RING_GAP = 6;
const RING_WIDTH = 24;
// the points of the ring that are looked at
const RING_ANGLES = 72;
const RING_CIRCLES = 4;

// The light that the sky and the ground give the vehicle, as spherical harmonics. Cesium works it
// out for each model from a map of the sky, which stops the page for more than a second when a
// log opens, and always with the same result: it leaves out the time of day. These are its
// values, so vehicles don't need the map (NO_SKY_MAP).
const SKY_LIGHT = [
    [0.1112, 0.1397, 0.1727],
    [0.0883, 0.1114, 0.1521],
    [-0.0001, -0.0001, 0],
    [0.001, 0.001, 0.001],
    [-0.0001, -0.0001, -0.0001],
    [0.0001, 0.0002, 0.0002],
    [-0.0151, -0.0126, -0.015],
    [0.0014, 0.0012, 0.0009],
    [-0.0344, -0.0303, -0.035],
].map((rgb) => new Cartesian3(...rgb));

// for the environmentMapOptions of a model
export const NO_SKY_MAP = { enabled: false };

// Mean luminance (0-1) of a ring in an image of RGBA bytes, null when it is all outside
export function ringLuminance(pixels, width, height, { x, y, inner, outer }) {
    let sum = 0;
    let count = 0;
    for (let circle = 0; circle < RING_CIRCLES; circle++) {
        const radius =
            inner + ((outer - inner) * (circle + 0.5)) / RING_CIRCLES;
        for (let n = 0; n < RING_ANGLES; n++) {
            const angle = (2 * Math.PI * n) / RING_ANGLES;
            const column = Math.floor(x + radius * Math.cos(angle));
            const row = Math.floor(y + radius * Math.sin(angle));
            if (column >= 0 && column < width && row >= 0 && row < height) {
                const i = 4 * (row * width + column);
                sum +=
                    0.2126 * pixels[i] +
                    0.7152 * pixels[i + 1] +
                    0.0722 * pixels[i + 2];
                count++;
            }
        }
    }
    return count > 0 ? sum / count / 255 : null;
}

// Keeps the vehicle visible in the 3D view.
// Lighting: with the log's real time and place, the sun lights the vehicle and the ground as it
// did then, night included. Without them (no absolute time or no position), a light from the
// camera shows the vehicle in its own colours and the ground stays fully lit.
// Outline: black or white around the vehicle, whichever contrasts with what surrounds it.
export class VehicleVisibility {
    constructor(viewer, getVehicle) {
        this.viewer = viewer;
        this.getVehicle = getVehicle;
        const globe = viewer.scene.globe;
        this.defaultFade = [
            globe.lightingFadeOutDistance,
            globe.lightingFadeInDistance,
        ];
        this.sunLight = new SunLight();
        this.cameraLight = new DirectionalLight({
            direction: new Cartesian3(0, 0, -1),
        });
        this.realLighting = true;
        this.outlineDark = false;
        this.lastCheck = 0;
        this.checking = false; // the pixels of the last check are on their way
        viewer.scene.sphericalHarmonicCoefficients = SKY_LIGHT;
        this.sphere = new BoundingSphere();
        this.onPreRender = () => this.followCamera();
        this.onPostRender = (scene, time) => this.updateOutline(time);
        viewer.scene.preRender.addEventListener(this.onPreRender);
        viewer.scene.postRender.addEventListener(this.onPostRender);
    }

    setRealLighting(real) {
        const scene = this.viewer.scene;
        this.realLighting = real;
        scene.light = real ? this.sunLight : this.cameraLight;
        // Cesium only shades the ground from far away (beyond about 10,000 km) by default; with
        // real lighting shade it at any distance (its night side keeps 30 % of the brightness)
        const [fadeOut, fadeIn] = real ? [0, 1] : this.defaultFade;
        scene.globe.lightingFadeOutDistance = fadeOut;
        scene.globe.lightingFadeInDistance = fadeIn;
        scene.requestRender();
    }

    followCamera() {
        if (!this.realLighting) {
            Cartesian3.clone(
                this.viewer.scene.camera.directionWC,
                this.cameraLight.direction,
            );
        }
    }

    // A vehicle is drawn with its outline from the start: adding it later compiles its shaders again
    get outline() {
        return {
            silhouetteColor: this.outlineDark ? Color.BLACK : Color.WHITE,
            silhouetteSize: OUTLINE_SIZE,
        };
    }

    async updateOutline(time) {
        const now = performance.now();
        if (this.checking || now - this.lastCheck < CHECK_INTERVAL_MS) {
            return;
        }
        this.lastCheck = now;
        const vehicle = this.getVehicle();
        const ring = vehicle?.model && this.ringAround(vehicle, time);
        if (!ring) {
            return;
        }
        this.checking = true;
        const luminance = await this.luminanceOf(ring);
        this.checking = false;
        if (luminance === null || this.viewer.isDestroyed()) {
            return;
        }
        // switch only past a margin, so a background near the middle does not make it flicker
        const dark = luminance > (this.outlineDark ? 0.4 : 0.6);
        if (dark !== this.outlineDark) {
            this.outlineDark = dark;
            vehicle.model.silhouetteColor = this.outline.silhouetteColor;
            this.viewer.scene.requestRender();
        }
    }

    // The ring around the vehicle in the frame just drawn, in canvas pixels from the bottom left
    // corner; null when the vehicle is not on screen
    ringAround(vehicle, time) {
        const scene = this.viewer.scene;
        const position = vehicle.position?.getValue(time);
        const center =
            position &&
            SceneTransforms.worldToWindowCoordinates(scene, position);
        if (!center) {
            return null;
        }
        const canvas = scene.canvas;
        const scale = canvas.width / canvas.clientWidth; // drawing-buffer pixels per CSS pixel
        let radius = 8; // CSS pixels, when the model's size is not known yet
        if (
            this.viewer.dataSourceDisplay.getBoundingSphere(
                vehicle,
                false,
                this.sphere,
            ) === BoundingSphereState.DONE
        ) {
            const metersPerPixel = scene.camera.getPixelSize(
                this.sphere,
                canvas.width,
                canvas.height,
            );
            // 0 with the camera inside the vehicle's bounding sphere (a large model size, close up)
            if (!Number.isFinite(metersPerPixel) || metersPerPixel <= 0) {
                return null;
            }
            radius = this.sphere.radius / metersPerPixel / scale;
        }
        const inner = (radius + RING_GAP) * scale;
        const outer = inner + RING_WIDTH * scale;
        // a ring larger than the view: the vehicle fills it, there is no background to measure
        if (
            !Number.isFinite(outer) ||
            outer >= Math.hypot(canvas.width, canvas.height)
        ) {
            return null;
        }
        return {
            x: center.x * scale,
            y: canvas.height - center.y * scale,
            inner,
            outer,
        };
    }

    // null when nothing of the ring is on screen
    async luminanceOf(ring) {
        const canvas = this.viewer.scene.canvas;
        const left = Math.max(0, Math.floor(ring.x - ring.outer));
        const bottom = Math.max(0, Math.floor(ring.y - ring.outer));
        const width =
            Math.min(canvas.width, Math.ceil(ring.x + ring.outer)) - left;
        const height =
            Math.min(canvas.height, Math.ceil(ring.y + ring.outer)) - bottom;
        if (width <= 0 || height <= 0) {
            return null;
        }
        const pixels = await readPixels(canvas, {
            x: left,
            y: bottom,
            width,
            height,
        });
        return (
            pixels &&
            ringLuminance(pixels, width, height, {
                ...ring,
                x: ring.x - left,
                y: ring.y - bottom,
            })
        );
    }

    destroy() {
        this.viewer.scene.preRender.removeEventListener(this.onPreRender);
        this.viewer.scene.postRender.removeEventListener(this.onPostRender);
    }
}
