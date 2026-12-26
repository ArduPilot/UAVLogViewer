import { setTimeout as sleep } from "node:timers/promises";

const LOG_TIMEOUT_MS = 120000;
const MAP_TIMEOUT_MS = 60000;
const PLAY_MS = 3000;
// after a change of the plot: it draws, and once more when the zoom settles
const SETTLE_MS = 1200;

// each one gets a y axis of its own
const LINES = {
    dataflash: [
        "ATT.Roll",
        "ATT.Pitch",
        "ATT.Yaw",
        "ATT.DesRoll",
        "ATT.DesPitch",
    ],
    mavlink: [
        "ATTITUDE.roll",
        "ATTITUDE.pitch",
        "ATTITUDE.yaw",
        "VFR_HUD.alt",
        "VFR_HUD.groundspeed",
    ],
};
const ZOOMS = ["Zoom in", "Zoom in", "Zoom out", "Zoom out"];

// These run in the page.

// the time since the page opened of a mark that the app makes, or null if it does not come
async function markTime(name, timeout) {
    const deadline = performance.now() + timeout;
    while (performance.now() < deadline) {
        const [mark] = performance.getEntriesByName(name, "mark");
        if (mark) {
            return mark.startTime;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return null;
}

function longestTask() {
    return new Promise((resolve) => {
        new PerformanceObserver((list) =>
            resolve(Math.max(...list.getEntries().map((e) => e.duration))),
        ).observe({ type: "longtask", buffered: true });
        // none
        setTimeout(() => resolve(0), 1000);
    });
}

async function countFrames(duration) {
    const end = performance.now() + duration;
    let frames = 0;
    while (performance.now() < end) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        frames += 1;
    }
    return frames;
}

function pressPlay() {
    const buttons = document.querySelectorAll(".cesium-animation-rectButton");
    [...buttons]
        .find((button) => button.textContent.includes("Play Forward"))
        .dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

function hideMap() {
    document.querySelector('[title="Hide the 3D view"]').click();
}

function search(text) {
    const field = document.querySelector('input[type="search"]');
    field.value = text;
    field.dispatchEvent(new Event("input"));
}

// presses a field in the sidebar; its message is in the last row above it that opens a list
function addLine(expression) {
    let message;
    for (const row of document.querySelectorAll(
        ".tree-row > button:first-child",
    )) {
        const label = row.querySelector("span")?.textContent.trim();
        if (!row.hasAttribute("aria-pressed")) {
            message = label;
        } else if (`${message}.${label}` === expression) {
            row.click();
            return;
        }
    }
    throw new Error(`the log has no ${expression}`);
}

function plottedPoints() {
    const plot = document.querySelector(".js-plotly-plot");
    return plot.data.map(({ x }) => x.length);
}

function pressInPlot(title) {
    document
        .querySelector(`[data-title="${title}"]`)
        .dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

// Milliseconds that the page's thread works because of an action, until it settles
async function workOf(devtools, action, settle = SETTLE_MS) {
    const before = await devtools.metric("TaskDuration");
    const result = await action();
    await sleep(settle);
    const after = await devtools.metric("TaskDuration");
    return { ms: (after - before) * 1000, result };
}

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

async function measurePlots(devtools, mavlink) {
    const adds = [];
    for (const line of mavlink ? LINES.mavlink : LINES.dataflash) {
        await devtools.run(search, line);
        await sleep(500);
        const { ms } = await workOf(devtools, () =>
            devtools.run(addLine, line),
        );
        adds.push(ms);
    }
    const points = await devtools.run(plottedPoints);
    if (points.length !== adds.length || points.includes(0)) {
        throw new Error(`some lines have no points: ${points}`);
    }
    const zooms = [];
    for (const button of ZOOMS) {
        const { ms } = await workOf(devtools, () =>
            devtools.run(pressInPlot, button),
        );
        zooms.push(ms);
    }
    return { add: mean(adds), zoom: mean(zooms) };
}

// Opens a log and uses it as a person would. A measure is null when the log has nothing for it.
export async function measurePage(devtools, url) {
    await devtools.send("Page.navigate", { url });
    const loaded = await devtools.run(markTime, "log-loaded", LOG_TIMEOUT_MS);
    if (loaded === null) {
        throw new Error("the log did not load");
    }
    const map = await devtools.run(markTime, "3d-ready", MAP_TIMEOUT_MS);
    const longest = await devtools.run(longestTask);
    // the camera moves to the flight
    await sleep(2000);
    await devtools.send("HeapProfiler.collectGarbage");
    const heap = await devtools.metric("JSHeapUsedSize");

    let frame = null;
    if (map !== null) {
        await devtools.run(pressPlay);
        const { ms, result: frames } = await workOf(
            devtools,
            () => devtools.run(countFrames, PLAY_MS),
            0,
        );
        frame = ms / frames;
        await devtools.run(hideMap);
        await sleep(500);
    }
    const mavlink = /\.tlog$|sample$/.test(url);
    const { add, zoom } = await measurePlots(devtools, mavlink);
    return {
        "log loaded (s)": loaded / 1000,
        "3D ready (s)": map === null ? null : map / 1000,
        "longest stop (ms)": longest,
        "JS heap (MB)": heap / 1e6,
        "3D frame (ms)": frame,
        "add a line (ms)": add,
        "zoom (ms)": zoom,
    };
}
