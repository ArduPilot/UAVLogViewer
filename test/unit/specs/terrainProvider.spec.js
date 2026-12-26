import { CesiumTerrainProvider, EllipsoidTerrainProvider } from "cesium";
import {
    LOCAL_TERRAIN_URL,
    PUBLIC_TERRAIN_URL,
    loadTerrainProvider,
} from "@/features/scene/lib/terrainProvider.js";

// no network: Cesium's terrain classes are replaced, and each test says which servers answer
vi.mock("cesium", () => ({
    CesiumTerrainProvider: { fromUrl: vi.fn() },
    EllipsoidTerrainProvider: class {},
}));

const servers = (...available) =>
    CesiumTerrainProvider.fromUrl.mockImplementation(async (url) => {
        if (!available.includes(url)) {
            throw new Error("not available");
        }
        return { url };
    });
const requested = () =>
    CesiumTerrainProvider.fromUrl.mock.calls.map(([url]) => url);

describe("3D terrain source", () => {
    beforeEach(() => {
        CesiumTerrainProvider.fromUrl.mockReset();
        vi.spyOn(console, "warn").mockImplementation(() => {});
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test("the app's own tileset is used alone", async () => {
        servers(LOCAL_TERRAIN_URL, PUBLIC_TERRAIN_URL);
        expect(await loadTerrainProvider(true)).toEqual({
            url: LOCAL_TERRAIN_URL,
        });
        expect(requested()).toEqual([LOCAL_TERRAIN_URL]);
    });

    test("without its own tileset, ArduPilot's is used when online", async () => {
        servers(PUBLIC_TERRAIN_URL);
        expect(await loadTerrainProvider(true)).toEqual({
            url: PUBLIC_TERRAIN_URL,
        });
        expect(requested()).toEqual([LOCAL_TERRAIN_URL, PUBLIC_TERRAIN_URL]);
    });

    test("offline, ArduPilot's server is not asked and the globe is flat", async () => {
        servers(PUBLIC_TERRAIN_URL);
        expect(await loadTerrainProvider(false)).toBeInstanceOf(
            EllipsoidTerrainProvider,
        );
        expect(requested()).toEqual([LOCAL_TERRAIN_URL]);
    });

    test("the globe is flat when no server answers", async () => {
        servers();
        expect(await loadTerrainProvider(true)).toBeInstanceOf(
            EllipsoidTerrainProvider,
        );
    });
});
