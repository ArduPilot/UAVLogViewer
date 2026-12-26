// Runs a listener at once. One that throws (or rejects) is logged, so that the others still run.
async function call(event, handler, args) {
    try {
        await handler(...args);
    } catch (error) {
        console.error(`Error in event handler for "${event}":`, error);
    }
}

// The app-wide event bus. It used to be a bare Vue 2 instance (Vue 3 has none); this keeps its
// API: $on, $off and $emit with any number of arguments.
export function createEventHub() {
    const listeners = new Map();
    const listenersOf = (event) => listeners.get(event) ?? new Set();

    return {
        // a handler added twice runs once
        $on(event, handler) {
            listeners.set(event, listenersOf(event).add(handler));
            return this;
        },
        // Removes this handler for the event. Every listener must remove its own handler:
        // a missing handler is an error here, where Vue removed everyone's listeners.
        $off(event, handler) {
            if (typeof handler !== "function") {
                throw new TypeError(
                    `eventHub.$off("${event}") needs the handler to remove`,
                );
            }
            listenersOf(event).delete(handler);
            return this;
        },
        $emit(event, ...args) {
            // a copy: listeners can come and go meanwhile
            for (const handler of [...listenersOf(event)]) {
                call(event, handler, args);
            }
            return this;
        },
        listenerCount(event) {
            return listenersOf(event).size;
        },
    };
}

export const eventHub = createEventHub();
