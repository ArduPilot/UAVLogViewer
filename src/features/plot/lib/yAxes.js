// Where the y axes go: beside the plot, each with the room of its own numbers. Plotly can move them
// apart too (autoshift), but then it draws everything twice, with every zoom.

const GAP = 10; // between the numbers of an axis and the next one, with the ticks
const STEP = 4; // the room grows by steps, so that a digit does not move the axes each time
const SPARE = 12; // and stays while no more than this is left over
const FIRST_ROOM = 32; // before the first drawing
const HIDDEN_WIDTH = 1000; // a hidden plot has none; it is drawn again when shown

const visibleAxes = (layout) =>
    Object.keys(layout).filter(
        (name) => name.startsWith("yaxis") && layout[name].visible !== false,
    );

export class AxisRooms {
    constructor() {
        this.rooms = new Map();
    }

    // Measures the numbers drawn in the plot. shrink: an axis can also lose room
    measure(element, shrink) {
        for (const name of visibleAxes(element.layout)) {
            const id = name.replace("axis", "");
            const labels = element.querySelectorAll(`.${id}tick text`);
            const widths = [...labels].map(
                (label) => label.getBoundingClientRect().width,
            );
            const needed = Math.max(0, ...widths) + GAP;
            const room = this.rooms.get(name) ?? 0;
            if (needed > room || (shrink && needed < room - SPARE)) {
                this.rooms.set(name, Math.ceil(needed / STEP) * STEP);
            }
        }
    }

    // The part of the width (in pixels) for the data, and the place of each axis: the first one of
    // each side is beside the data
    places(layout, shownWidth) {
        const width = shownWidth || HIDDEN_WIDTH;
        const used = { left: 0, right: 0 };
        const offsets = visibleAxes(layout).map((name) => {
            const { side } = layout[name];
            const offset = used[side];
            used[side] += this.rooms.get(name) ?? FIRST_ROOM;
            return [name, side, offset];
        });
        const inside = (share) => Math.min(Math.max(share, 0), 1);
        // half of the width is for the data, whatever the axes need
        const scale = Math.min(1, width / 2 / (used.left + used.right || 1));
        const start = inside((used.left * scale) / width);
        const end = inside(1 - (used.right * scale) / width);
        const positions = offsets.map(([name, side, offset]) => {
            const share = (offset * scale) / width;
            return [
                name,
                inside(side === "left" ? start - share : end + share),
            ];
        });
        return { domain: [start, end], positions };
    }
}
