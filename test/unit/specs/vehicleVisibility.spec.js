import {
    NO_SKY_MAP,
    ringLuminance,
    VehicleVisibility,
} from "@/features/scene/lib/vehicleVisibility.js";
import { readPixels } from "@/features/scene/lib/pixelReader.js";
import { Color } from "cesium";

vi.mock("@/features/scene/lib/pixelReader.js", () => ({
    readPixels: vi.fn(),
}));

const SIZE = 100;
const RING = { x: 50, y: 50, inner: 20, outer: 40 };

// an image with the color that colorAt gives to each pixel
function image(colorAt) {
    const pixels = new Uint8Array(4 * SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            pixels.set([...colorAt(x, y), 255], 4 * (y * SIZE + x));
        }
    }
    return pixels;
}

const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];

describe("the luminance around the vehicle", () => {
    test("looks at the ring only, not at the vehicle inside it", () => {
        const pixels = image((x, y) =>
            Math.hypot(x - 50, y - 50) < 18 ? BLACK : WHITE,
        );
        expect(ringLuminance(pixels, SIZE, SIZE, RING)).toBeCloseTo(1);
    });

    test("is the mean of what surrounds the vehicle", () => {
        const half = image((x) => (x < 50 ? BLACK : WHITE));
        expect(ringLuminance(half, SIZE, SIZE, RING)).toBeCloseTo(0.5, 1);
        const green = image(() => [0, 255, 0]);
        expect(ringLuminance(green, SIZE, SIZE, RING)).toBeCloseTo(0.7152);
    });

    test("leaves out what is outside the image", () => {
        const pixels = image(() => WHITE);
        const corner = { ...RING, x: 0, y: 0 };
        expect(ringLuminance(pixels, SIZE, SIZE, corner)).toBeCloseTo(1);
        const outside = { ...RING, x: -500 };
        expect(ringLuminance(pixels, SIZE, SIZE, outside)).toBeNull();
    });
});

describe("the outline of the vehicle", () => {
    const event = () => ({ addEventListener() {}, removeEventListener() {} });

    // a vehicle in the middle of the view, over a background of one color
    function visibility() {
        const vehicle = { model: {} };
        const scene = {
            globe: {},
            preRender: event(),
            postRender: event(),
            canvas: { width: SIZE, height: SIZE, clientWidth: SIZE },
            requestRender: vi.fn(),
        };
        const viewer = { scene, isDestroyed: () => false };
        const shown = new VehicleVisibility(viewer, () => vehicle);
        shown.ringAround = () => RING;
        const check = (gray) => {
            readPixels.mockResolvedValue(gray && image(() => gray));
            shown.lastCheck = -Infinity;
            return shown.updateOutline();
        };
        return { shown, vehicle, scene, check };
    }

    test("is there from the start, and contrasts with the background", async () => {
        const { shown, vehicle, check } = visibility();
        expect(shown.outline.silhouetteColor).toBe(Color.WHITE);
        expect(shown.outline.silhouetteSize).toBeGreaterThan(0);
        await check(WHITE);
        expect(vehicle.model.silhouetteColor).toBe(Color.BLACK);
        // a vehicle added now, after changing the position source for example
        expect(shown.outline.silhouetteColor).toBe(Color.BLACK);
        await check(BLACK);
        expect(vehicle.model.silhouetteColor).toBe(Color.WHITE);
    });

    test("does not flicker over a background in the middle", async () => {
        const { shown, check } = visibility();
        await check([140, 140, 140]);
        expect(shown.outlineDark).toBe(false);
        await check(WHITE);
        await check([120, 120, 120]);
        expect(shown.outlineDark).toBe(true);
    });

    test("stays when the pixels cannot be read, and is checked again", async () => {
        const { shown, check } = visibility();
        await check(WHITE);
        await check(null);
        expect(shown.outlineDark).toBe(true);
        await check(BLACK);
        expect(shown.outlineDark).toBe(false);
    });

    test("vehicles get the light of the sky without its map", () => {
        const { scene } = visibility();
        expect(NO_SKY_MAP.enabled).toBe(false);
        expect(scene.sphericalHarmonicCoefficients).toHaveLength(9);
    });
});
