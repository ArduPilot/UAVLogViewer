// Measures the production build (npm run build) in a headless Chrome or Edge, without network:
//
//   npm run bench                             the sample log
//   npm run bench -- flight.bin flight.tlog   these logs
//     --runs 5             times each log is opened (3), always with a new browser profile
//     --save before.json   keeps the results...
//     --compare before.json  ...to see how much another build changes them
//     --dist folder        another build
//     --terrain folder     a quantized-mesh tileset, as in dist/quantized (without it, a flat globe)
//
// The browser is found in its usual places, or in $BROWSER_PATH. Close other programs, and
// measure both builds one right after the other: the computer is not as fast all day.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";

import { connect } from "./devtools.js";
import { measurePage } from "./page.js";
import { serveFiles } from "./server.js";

const { values: options, positionals: logs } = parseArgs({
    allowPositionals: true,
    options: {
        runs: { type: "string", default: "3" },
        save: { type: "string" },
        compare: { type: "string" },
        dist: { type: "string", default: "dist" },
        terrain: { type: "string" },
    },
});

const BROWSERS = [
    process.env.BROWSER_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ...[
        process.env.PROGRAMFILES,
        process.env["PROGRAMFILES(X86)"],
        process.env.LOCALAPPDATA,
    ].flatMap((folder) => [
        folder && path.join(folder, "Google/Chrome/Application/chrome.exe"),
        folder && path.join(folder, "Microsoft/Edge/Application/msedge.exe"),
    ]),
];

// the same build measured twice can differ this much, even when the ranges of the runs do not overlap
const NOISE_PERCENT = 20;

function fail(message) {
    console.error(message);
    process.exit(1);
}

// a new profile each time: nothing is stored from the previous run
async function withBrowser(program, work) {
    const profile = mkdtempSync(path.join(tmpdir(), "uavlogviewer-bench-"));
    const browser = spawn(
        program,
        [
            "--headless=new",
            "--remote-debugging-port=0",
            `--user-data-dir=${profile}`,
            "--no-first-run",
            "--disable-extensions",
            "--window-size=1600,900",
            // only this computer: no terrain, maps or analytics from the network
            "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost",
            "about:blank",
        ],
        { stdio: "ignore", windowsHide: true },
    );
    const closed = new Promise((resolve) => browser.once("exit", resolve));
    let devtools;
    try {
        devtools = await connect(profile);
        return await work(devtools);
    } finally {
        // closed by itself, it leaves no window behind
        await devtools?.closeBrowser();
        await Promise.race([closed, sleep(10000, null, { ref: false })]);
        browser.kill();
        rmSync(profile, {
            recursive: true,
            force: true,
            maxRetries: 20,
            retryDelay: 250,
        });
    }
}

const median = (values) => {
    const sorted = values.toSorted((a, b) => a - b);
    const middle = sorted.length >> 1;
    return sorted.length % 2
        ? sorted[middle]
        : (sorted[middle - 1] + sorted[middle]) / 2;
};

// the runs of a log ([{ measure: value }]) as { measure: { median, min, max } }
function summary(runs) {
    return Object.fromEntries(
        Object.keys(runs[0]).map((name) => {
            const values = runs
                .map((run) => run[name])
                .filter((value) => value !== null);
            return [
                name,
                values.length === 0
                    ? null
                    : {
                          median: median(values),
                          min: Math.min(...values),
                          max: Math.max(...values),
                      },
            ];
        }),
    );
}

const rounded = (value) => Number(value.toPrecision(3));

function table(measures, before = {}) {
    return Object.fromEntries(
        Object.entries(measures).map(([name, now]) => {
            if (now === null) {
                return [name, { median: "-" }];
            }
            const row = {
                median: rounded(now.median),
                "min to max": `${rounded(now.min)} to ${rounded(now.max)}`,
            };
            const old = before[name];
            if (old) {
                const change = (now.median / old.median - 1) * 100;
                const alike =
                    Math.abs(change) < NOISE_PERCENT ||
                    (now.min <= old.max && old.min <= now.max);
                row.before = rounded(old.median);
                const sign = change > 0 ? "+" : "";
                const doubt = alike ? " (noise?)" : "";
                row.change = `${sign}${change.toFixed(0)}%${doubt}`;
            }
            return [name, row];
        }),
    );
}

const browserPath = BROWSERS.find((file) => file && existsSync(file));
const runs = Number(options.runs);
if (!existsSync(path.join(options.dist, "index.html"))) {
    fail(`no build in ${options.dist}: run \`npm run build\` first`);
}
if (!browserPath) {
    fail("no Chrome or Edge found: set BROWSER_PATH");
}
if (!Number.isInteger(runs) || runs < 1) {
    fail("--runs is a number, from 1");
}
const missing = logs.find((log) => !existsSync(log));
if (missing) {
    fail(`${missing} does not exist`);
}
const before = options.compare
    ? JSON.parse(readFileSync(options.compare, "utf8"))
    : {};

const server = await serveFiles({
    dist: path.resolve(options.dist),
    terrain: options.terrain && path.resolve(options.terrain),
    logs: logs.map((log) => path.resolve(log)),
});
const pages = logs.length
    ? logs.map((log, i) => {
          const name = path.basename(log);
          const url = `/logs/${i}/${name}`;
          return [name, `?file=${encodeURIComponent(url)}`];
      })
    : [["sample", "?file=sample"]];

const results = {};
try {
    for (const [name, query] of pages) {
        const measured = [];
        for (let run = 1; run <= runs; run++) {
            console.log(`${name}: run ${run} of ${runs}`);
            measured.push(
                await withBrowser(browserPath, (devtools) =>
                    measurePage(devtools, `${server.url}/${query}`),
                ),
            );
        }
        results[name] = summary(measured);
        console.table(table(results[name], before[name]));
    }
} finally {
    server.close();
}
if (options.save) {
    await writeFile(options.save, `${JSON.stringify(results, null, 4)}\n`);
}
