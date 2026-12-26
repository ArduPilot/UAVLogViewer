import { AxisRooms } from "@/features/plot/lib/yAxes.js";

// a plot whose axes have numbers of these widths, in pixels
function plotWith(widths) {
    const element = document.createElement("div");
    element.layout = {};
    for (const [name, [side, width]] of Object.entries(widths)) {
        element.layout[name] = { side, visible: width > 0 };
        const tick = document.createElement("div");
        tick.className = `${name.replace("axis", "")}tick`;
        tick.innerHTML = "<text>1</text>";
        tick.firstChild.getBoundingClientRect = () => ({ width });
        element.append(tick);
    }
    return element;
}

test("each y axis has the room of its numbers, beside the data", () => {
    const element = plotWith({
        yaxis: ["left", 30],
        yaxis2: ["left", 10],
        yaxis3: ["left", 0], // not in use
        yaxis4: ["right", 50],
        yaxis5: ["right", 6],
    });
    const rooms = new AxisRooms();
    rooms.measure(element, true);
    const { domain, positions } = rooms.places(element.layout, 1000);
    expect(domain).toEqual([0.06, 0.924]);
    expect(Object.fromEntries(positions)).toEqual({
        yaxis: 0.06,
        yaxis2: expect.closeTo(0.02),
        yaxis4: 0.924,
        yaxis5: 0.984,
    });
});

test("the axes stay while their numbers are about as wide", () => {
    const rooms = new AxisRooms();
    const roomFor = (width, shrink = true) => {
        const element = plotWith({ yaxis: ["left", width] });
        rooms.measure(element, shrink);
        return rooms.places(element.layout, 1000).domain[0] * 1000;
    };
    expect(roomFor(30)).toBe(40);
    expect(roomFor(24)).toBe(40);
    expect(roomFor(31)).toBe(44);
    // while it zooms
    expect(roomFor(10, false)).toBe(44);
    expect(roomFor(10)).toBe(20);
});

test("the data keep half of a narrow plot", () => {
    const element = plotWith({ yaxis: ["left", 90], yaxis2: ["right", 90] });
    const rooms = new AxisRooms();
    rooms.measure(element, true);
    expect(rooms.places(element.layout, 200).domain).toEqual([0.25, 0.75]);
    // hidden
    expect(rooms.places(element.layout, 0).domain).toEqual([0.1, 0.9]);
});
