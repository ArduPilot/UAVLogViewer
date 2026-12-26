const EVENTS = ["togglePlot", "addPlots"];

// The plot's code downloads when it is first needed. Until the plot is there ("plotReady"), this
// keeps what the sidebar and the windows ask of it, and then asks again.
export function holdPlots(eventHub) {
    let held = [];
    const holders = EVENTS.map((event) => [
        event,
        (...args) => held.push([event, args]),
    ]);
    for (const [event, hold] of holders) {
        eventHub.$on(event, hold);
    }

    const stop = () => {
        for (const [event, hold] of holders) {
            eventHub.$off(event, hold);
        }
        eventHub.$off("plotReady", release);
    };
    function release() {
        stop();
        for (const [event, args] of held) {
            eventHub.$emit(event, ...args);
        }
        held = [];
    }
    eventHub.$on("plotReady", release);

    return {
        // another log: the plots asked for were of the previous one
        clear() {
            held = [];
        },
        stop,
    };
}
