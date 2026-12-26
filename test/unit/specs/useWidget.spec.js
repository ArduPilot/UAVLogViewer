import { createApp, h } from "vue";
import { useWidget } from "@/features/widgets/core/useWidget.js";
import { eventHub } from "@/shared/lib/eventHub.js";

test("a closed window stops listening to the parameters", () => {
    const before = eventHub.listenerCount("paramsUpdated");
    const app = createApp({
        setup(props, { emit }) {
            const widget = useWidget(props, emit, {
                name: "Test",
                width: 100,
                height: 100,
                left: 0,
                top: 0,
            });
            return () => h("div", { id: widget.getDivName() });
        },
    });
    app.mount(document.body.appendChild(document.createElement("div")));
    expect(eventHub.listenerCount("paramsUpdated")).toBe(before + 1);
    app.unmount();
    expect(eventHub.listenerCount("paramsUpdated")).toBe(before);
});
