// The whole log below a plot, from edge to edge, with the part on screen between two handles. Plotly's
// range slider is only as wide as its x axis, and draws every point again with each zoom.
// Times are positions on the plot's x axis (see plotTimeAxis.js). Its look is in logPlot.css.

const MIN_WIDTH = 8; // pixels between the handles
const PADDING = 4;

// the lowest and highest value of the traces on each y axis
function valueRanges(traces) {
    const ranges = new Map();
    for (const { y, yaxis = "y" } of traces) {
        const range = ranges.get(yaxis) ?? [Infinity, -Infinity];
        for (const value of y) {
            if (value !== null) {
                range[0] = Math.min(range[0], value);
                range[1] = Math.max(range[1], value);
            }
        }
        ranges.set(yaxis, range);
    }
    return ranges;
}

// the part of a column of pixels ({ left, top, bottom }) that a line covers with one more point
function covered(column, left, height) {
    return column?.left === left
        ? {
              left,
              top: Math.min(column.top, height),
              bottom: Math.max(column.bottom, height),
          }
        : { left, top: height, bottom: height };
}

// Only the points that change what a column of pixels shows
function drawLine(context, { x, y }, toX, toY) {
    let column = null; // the last one; null at the start and after a gap
    for (const [i, value] of y.entries()) {
        if (value === null) {
            column = null;
            continue;
        }
        const left = Math.round(toX(x[i]));
        const height = toY(value);
        if (column === null) {
            context.moveTo(left, height);
        } else if (
            left !== column.left ||
            height < column.top ||
            height > column.bottom
        ) {
            context.lineTo(left, height);
        }
        column = covered(column, left, height);
    }
}

export class Overview {
    // onRange([from, to]): chosen here
    constructor(element, onRange) {
        this.element = element;
        this.onRange = onRange;
        this.traces = [];
        this.whole = [0, 1];
        this.shown = [0, 1];

        this.canvas = document.createElement("canvas");
        this.parts = {};
        for (const name of ["before", "after", "window", "from", "to"]) {
            this.parts[name] = document.createElement("div");
            this.parts[name].className = `overview__${name}`;
            this.parts[name].dataset.part = name;
        }
        element.replaceChildren(this.canvas, ...Object.values(this.parts));
        element.addEventListener("pointerdown", (event) => this.grab(event));
        this.resizes = new ResizeObserver(() => this.paint());
        this.resizes.observe(element);
    }

    draw(traces) {
        this.traces = traces.filter(
            ({ x, visible }) => x.length > 0 && visible !== "legendonly",
        );
        // hiding the last line keeps the times
        if (this.traces.length > 0) {
            this.whole = [
                Math.min(...this.traces.map(({ x }) => x[0])),
                Math.max(...this.traces.map(({ x }) => x.at(-1))),
            ];
        }
        this.paint();
    }

    paint() {
        const { clientWidth: width, clientHeight: height } = this.element;
        const scale = globalThis.devicePixelRatio || 1;
        this.canvas.width = width * scale;
        this.canvas.height = height * scale;
        const context = this.canvas.getContext("2d");
        context.scale(scale, scale);
        const [start, end] = this.whole;
        const toX = (time) => ((time - start) / (end - start || 1)) * width;
        const ranges = valueRanges(this.traces);
        for (const trace of this.traces) {
            const [low, high] = ranges.get(trace.yaxis ?? "y");
            const share = (height - 2 * PADDING) / (high - low || 1);
            context.beginPath();
            context.strokeStyle = trace.line.color;
            drawLine(
                context,
                trace,
                toX,
                (value) => height - PADDING - (value - low) * share,
            );
            context.stroke();
        }
    }

    // the times on screen
    show(range) {
        this.shown = range;
        const [start, end] = this.whole;
        const [from, to] = range.map((time) => {
            const share = (time - start) / (end - start || 1);
            return Math.min(Math.max(share, 0), 1) * 100;
        });
        const { before, after, window, ...handles } = this.parts;
        before.style.width = `${from}%`;
        after.style.width = `${100 - to}%`;
        window.style.left = `${from}%`;
        window.style.width = `${to - from}%`;
        handles.from.style.left = `${from}%`;
        handles.to.style.left = `${to}%`;
    }

    // The handles change one end, the part between them moves it all, and the rest chooses a new one
    grab(event) {
        const { left, width } = this.element.getBoundingClientRect();
        const [start, end] = this.whole;
        const perPixel = (end - start) / width;
        const least = MIN_WIDTH * perPixel;
        const inside = (time) => Math.min(Math.max(time, start), end);
        const timeAt = (pixel) => inside(start + (pixel - left) * perPixel);
        const [from, to] = this.shown.map(inside);
        const first = timeAt(event.clientX);
        const moves = {
            from: (time) => [Math.min(time, to - least), to],
            to: (time) => [from, Math.max(time, from + least)],
            window: (time) => {
                const shift = Math.min(
                    Math.max(time - first, start - from),
                    end - to,
                );
                return [from + shift, to + shift];
            },
        };
        const move =
            moves[event.target.dataset.part] ??
            ((time) => [Math.min(first, time), Math.max(first, time)]);

        const drag = ({ clientX }) => {
            const range = move(timeAt(clientX));
            if (range[1] - range[0] < least) {
                return;
            }
            this.show(range);
            // the plot follows as fast as it can
            cancelAnimationFrame(this.frame);
            this.frame = requestAnimationFrame(() => this.onRange(range));
        };
        const release = () => {
            this.element.removeEventListener("pointermove", drag);
            this.element.removeEventListener("pointerup", release);
            this.element.removeEventListener("pointercancel", release);
        };
        event.preventDefault();
        this.element.setPointerCapture(event.pointerId);
        this.element.addEventListener("pointermove", drag);
        this.element.addEventListener("pointerup", release);
        this.element.addEventListener("pointercancel", release);
    }

    destroy() {
        cancelAnimationFrame(this.frame);
        this.resizes.disconnect();
    }
}
