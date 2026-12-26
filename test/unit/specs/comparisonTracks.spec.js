import CesiumViewer from "@/features/scene/components/CesiumViewer.vue";

// the 3D view with sources that load when told to
function view(sources) {
    const loading = {};
    const drawn = [];
    const { plotComparisonTrajectories } = CesiumViewer.methods;
    return {
        loading,
        drawn,
        viewer: { scene: { requestRender: vi.fn() } },
        showTrajectory: true,
        state: {
            comparisonTrajectories: sources,
            comparisonTrajectoryColors: ["#ff0000", "#00ff00"],
        },
        plotComparisonTrajectories,
        removeComparisonTrajectories: () => drawn.splice(0),
        comparisonPoints: (source) =>
            new Promise((resolve) => {
                loading[source] = [...(loading[source] ?? []), resolve];
            }),
        addComparisonTrajectory: (points, color) =>
            drawn.push([points, color.toCssHexString()]),
    };
}

test("a source that does not load does not hold the others, nor their colors", async () => {
    const scene = view(["GPS[0]", "POS"]);
    scene.plotComparisonTrajectories();
    scene.loading.POS[0]("pos");
    await vi.waitFor(() => expect(scene.drawn).toEqual([["pos", "#00ff00"]]));
});

test("asked for twice in a row, the tracks are drawn once", async () => {
    const scene = view(["POS"]);
    const both = [
        scene.plotComparisonTrajectories(),
        scene.plotComparisonTrajectories(),
    ];
    scene.loading.POS.forEach((load) => load("pos"));
    await Promise.all(both);
    expect(scene.drawn).toHaveLength(1);
});

test("those taken away while they load are not drawn", async () => {
    const scene = view(["POS"]);
    const first = scene.plotComparisonTrajectories();
    scene.state.comparisonTrajectories = [];
    await scene.plotComparisonTrajectories();
    scene.loading.POS[0]("pos");
    await first;
    expect(scene.drawn).toEqual([]);
});
