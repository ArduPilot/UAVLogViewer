import { bathymetryEntity } from "@/features/scene/lib/bathymetry.js";

describe("bathymetry", () => {
    test("draws nothing without a valid depth", () => {
        const positions = {
            time_boot_ms: [0, 1000],
            Lat: [1e7, 2e7],
            Lng: [3e7, 4e7],
        };
        const noDepth = { time_boot_ms: [0, 1000], Dist: [0, 0.05] };
        expect(bathymetryEntity(noDepth, positions)).toBeNull();
        // the rangefinder stopped before the first position
        const tooEarly = { time_boot_ms: [-1000], Dist: [5] };
        expect(bathymetryEntity(tooEarly, positions)).toBeNull();
    });
});
