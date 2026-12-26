import { JulianDate } from "cesium";

// Shows this part of the flight, unless the timeline already does (to the second): zooming it sends
// "setzoom", which changes the time range, which comes back here
export function zoomTimeline(timeline, start, stop) {
    const differs = (a, b) => Math.abs(JulianDate.secondsDifference(a, b)) > 1;
    if (
        differs(start, timeline._startJulian) ||
        differs(stop, timeline._endJulian)
    ) {
        timeline.zoomTo(start, stop);
    }
}

// The flight modes between two log times as a CSS gradient, or null without modes.
// changes: [time, mode]; colorAt gives Cesium's color at a time
export function modeGradient(changes, colorAt, start, end) {
    if (changes.length === 0) {
        return null;
    }
    // darker than on the track, for the white labels
    const css = (time) => {
        const { red, green, blue } = colorAt(time);
        return `rgb(${red * 150}, ${green * 150}, ${blue * 150})`;
    };
    const before = changes.findLast(([time]) => time <= start) ?? changes[0];
    let color = css(before[0]);
    const stops = [`${color} 0%`];
    for (const [time] of changes) {
        if (time > start && time < end) {
            const percentage = ((time - start) * 100) / (end - start);
            stops.push(`${color} ${percentage}%`);
            color = css(time);
            stops.push(`${color} ${percentage}%`);
        }
    }
    stops.push(`${color} 100%`);
    return `linear-gradient(to right, ${stops.join(", ")})`;
}
