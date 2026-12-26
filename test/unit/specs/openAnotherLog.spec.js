import { createApp, h, nextTick, reactive } from "vue";
import Collapse from "@/shared/ui/Collapse.vue";
import { eventHub } from "@/shared/lib/eventHub.js";
import { resetLogState, store } from "@/shared/stores/index.js";

test("another log starts without anything of the previous one", () => {
    const close = vi.fn();
    Object.assign(store, {
        processDone: true,
        plotOn: true,
        messages: { ATT: {} },
        messageTypes: { ATT: {} },
        expressions: [{ name: "ATT.Roll" }],
        comparisonTrajectories: ["POS"],
        heightOffset: 12,
        cameraType: "free",
        childPlots: [{ close }],
        showParams: true,
    });
    resetLogState();
    expect(close).toHaveBeenCalledOnce();
    expect(store).toMatchObject({
        processDone: false,
        plotOn: false,
        messages: {},
        messageTypes: {},
        expressions: [],
        comparisonTrajectories: [],
        heightOffset: 0,
        cameraType: "follow",
        childPlots: [],
        // the tool windows stay open, for the new log
        showParams: true,
    });
    expect(Object.keys(store.messages)).toEqual([]);
    store.showParams = false;
});

test("a search opens or folds a panel, and leaves it as it was", async () => {
    const props = reactive({ name: "panel", visible: true, forced: null });
    const app = createApp({ render: () => h(Collapse, props) });
    const states = [];
    const record = (name, open) => states.push(open);
    eventHub.$on("collapse-state", record);
    app.mount(document.createElement("div"));
    const last = () => states.at(-1);
    expect(last()).toBe(true);

    props.forced = false;
    await nextTick();
    expect(last()).toBe(false);
    props.forced = null;
    await nextTick();
    expect(last()).toBe(true);

    // closed by the user before the search
    eventHub.$emit("collapse-toggle", "panel");
    await nextTick();
    props.forced = true;
    await nextTick();
    expect(last()).toBe(true);
    props.forced = null;
    await nextTick();
    expect(last()).toBe(false);

    app.unmount();
    eventHub.$off("collapse-state", record);
});
