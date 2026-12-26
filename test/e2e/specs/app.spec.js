import { expect, test as base } from "@playwright/test";

// a test fails with any error that the page does not catch, also in the windows it opens
const test = base.extend({
    page: async ({ page, context }, use) => {
        const errors = [];
        context.on("weberror", (error) => errors.push(error.error().message));
        await use(page);
        expect(errors).toEqual([]);
    },
});

const plottedRange = (page) =>
    page
        .locator(".js-plotly-plot")
        .evaluate((plot) => plot.layout.xaxis.range.map(String));

// The bottom of the plot: the times of its axis and, under them, the bar with the whole log. Measured
// at once, and again until it is right: Plotly replaces the times each time it draws.
async function expectWholePlot(page) {
    await expect(async () => {
        const { times, bar, width, height } = await page.evaluate(() => {
            const box = (element) => element.getBoundingClientRect().toJSON();
            const labels = document.querySelectorAll(
                ".js-plotly-plot .xaxislayer-above .xtick text",
            );
            return {
                times: [...labels].map(box),
                bar: box(document.querySelector(".overview")),
                width: innerWidth,
                height: innerHeight,
            };
        });
        expect(times.length).toBeGreaterThan(1);
        expect(Math.max(...times.map((t) => t.bottom))).toBeLessThanOrEqual(
            bar.top + 1,
        );
        expect(bar.height).toBeGreaterThan(20);
        expect(bar.bottom).toBeLessThanOrEqual(height);
        expect(bar.right).toBeLessThanOrEqual(width);
    }).toPass({ timeout: 15000 });
}

test("the start page asks for a log", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#drop_zone")).toBeVisible();
});

test("a log is plotted and zoomed, also in a window of its own", async ({
    page,
}) => {
    await page.goto("/?file=sample");
    await page.getByRole("searchbox").fill("attitude.roll");
    await page
        .locator(".tree-row > button[aria-pressed]")
        .filter({ hasText: /^\s*roll\b/, visible: true })
        .first()
        .click();
    await expect(
        page.locator(".js-plotly-plot .scatterlayer .trace"),
    ).toHaveCount(1);
    await expectWholePlot(page);

    const whole = await plottedRange(page);
    await page.locator('[data-title="Zoom in"]').click();
    await expect.poll(() => plottedRange(page)).not.toEqual(whole);

    // the plot in its own window has the same zoom
    const opened = page.waitForEvent("popup");
    await page.locator('[data-title*="new window" i]').click();
    const popup = await opened;
    // as openWindow() asks for: here it would have the size of the main one
    await popup.setViewportSize({ width: 1000, height: 560 });
    await expectWholePlot(popup);
    expect(await plottedRange(popup)).toEqual(await plottedRange(page));
});

test("a log is shown in 3D", async ({ page }) => {
    await page.goto("/?file=sample");
    await expect(page.locator("#cesiumContainer canvas").first()).toBeVisible();
    await expect
        .poll(() =>
            page.evaluate(
                () => performance.getEntriesByName("3d-ready").length,
            ),
        )
        .toBe(1);
});
