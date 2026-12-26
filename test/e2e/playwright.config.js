import { fileURLToPath } from "node:url";

import { defineConfig, devices } from "@playwright/test";

const url = "http://localhost:8089";
const desktop = { viewport: { width: 1600, height: 900 } };

export default defineConfig({
    testDir: "specs",
    outputDir: "reports",
    // one browser at a time: the 3D view needs the whole computer
    workers: 1,
    timeout: 90000,
    expect: { timeout: 30000 },
    forbidOnly: Boolean(process.env.CI),
    reporter: "list",
    use: {
        baseURL: url,
        // Nothing leaves this computer, so a test is not a visit for the page's analytics:
        // no program listens at port 9
        proxy: { server: "http://localhost:9", bypass: "localhost" },
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
    },
    projects: [
        {
            // the one that is installed: Windows always has Edge, and GitHub's runners Chrome
            name: "chromium",
            use: {
                ...devices["Desktop Chrome"],
                ...desktop,
                channel: process.platform === "win32" ? "msedge" : "chrome",
            },
        },
        {
            // Playwright's own: npx playwright install firefox
            name: "firefox",
            // it has no WebGL in GitHub's runners, without a graphics card
            grepInvert: process.env.CI ? /3D/ : undefined,
            use: { ...devices["Desktop Firefox"], ...desktop },
        },
    ],
    // the production build, as npm start
    webServer: {
        command:
            "node node_modules/serve/build/main.js -s dist -l 8089 -c ../serve.json",
        cwd: fileURLToPath(new URL("../..", import.meta.url)),
        url,
    },
});
