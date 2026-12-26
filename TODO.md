# TODO — `upgrade` branch

What is left to do. What is done is in [`CHANGELOG.md`](CHANGELOG.md). The upgrade
itself, the reorganization of `src/` and the shared tool windows are done; next
come the sidebar, the optimization and the 2.0.0 release.

---

## Sidebar rework

The flow is agreed. Each step is shown before its commit.

- [ ] 1. Structure: the header, the views, the search and the footer (GitHub,
      guide, version) stay in place and only the middle scrolls. Home goes
      away. Open, beside the file's name, loads another log and warns first
      if there are plots; check that nothing of the previous log is left.
- [ ] 2. Plot and 3D show and hide their view, and are lit while it shows.
      Hiding the plot keeps its expressions, and the plot gets a close
      button like the 3D view's. Without a trajectory, 3D is disabled and
      says why. RC Inputs opens without the 3D view, which it doesn't need.
- [ ] 3. The menu goes away: its windows go to a Tools section and its files
      to a Files section. One kind of section and row for all of them, with
      the same caret, sizes and indentation. Rows and the drop zone are real
      buttons, so the keyboard reaches them.
- [ ] 4. Plots: the actions in one line, a list as tall as its content, and
      the plotted fields marked with the color of their line. Opening a
      preset replaces the plots: offer to undo it.
- [ ] 5. Search: it only looks at field names today. Typing `CTUN` or
      `GPS[0]` finds nothing. Search messages, instances, presets, tools
      and files too.
- [ ] 6. One animation, 0.2 s as in `docs/ui-standard.md`: the panels take
      0.35 s (Bootstrap's) and the color picker has none.
- [ ] 7. Colors of the new buttons for the whole sidebar, and the logo: the
      jet taking off, white with a sky-blue tail, on dark, also as the page's
      icon.
- [ ] Closing the browser's tab loses the plots: warn when there are any.

## Phase 5 — optimize

- [ ] Load Cesium and Plotly only when needed (`defineAsyncComponent`):
      today the first screen downloads Cesium (4.2 MB), Plotly (1.1 MB)
      and the app (3.1 MB).
- [ ] Shrink the app chunk: the MAVLink binding and the XML docs load on
      the main thread.
- [ ] Assets: `home2.png` (3.2 MB) to a small WebP/PNG; `boat.glb`
      (9.3 MB) and `bluerovsimple.glb` (2.9 MB) with meshopt/Draco and
      smaller textures.
- [ ] Consistent vehicle models: scale `bluerovsimple.glb` in the file
      and drop the code special case (fork issue #1); check sizes and axes
      of all models (fork issue #3).
- [ ] Finish splitting `CesiumViewer.vue` (1686 lines): the clock and the
      timeline are left. SonarQube's leftovers: an `await` inside a loop
      there, and functions with 8–9 parameters in `bathymetry.js`.
- [ ] Starting Cesium stops the page several times, up to 1 s each: the plots
      and the menu can be used meanwhile, but not smoothly.
- [ ] Merge the duplicated code of `Plotly.vue` and `PlotlyPopup.vue`
      (mode bands, zoom, CSV, cursor).
- [ ] Cognitive complexity: lower SonarJS's limit once the splits are
      done. (The leap-second if-chain was one contributor — already
      cleared.)
- [ ] Performance tests: a repeatable benchmark (parse time, 3D ready,
      heap after GC, frame time, plot redraw) from `perf-pre.js` /
      `perf-eval.js`, run offline with the local terrain, before and
      after each change. Known cost: the date axis adds about 1 µs per
      plotted point per redraw.

## Housekeeping

- [ ] Run the Nightwatch e2e on the Vite build (skipped: it loads the
      page online and reports a visit to ArduPilot's analytics).
- [ ] `npm audit`: 9 advisories left (2026-12-25), none critical and none
      in production (`npm audit --omit=dev` is clean). The Stylelint
      HTML/Vue configs wait for a postcss-html with a fixed htmlparser2,
      and Nightwatch has no fixed release. Never use `--force`: it
      downgrades them (Nightwatch to 2.0.10). Recheck after Phase 5.
- [ ] The 3D clock may show the UTC date with the local time (sample log: Aug 8,
      12:06 a.m., where the plot says Aug 9). Check it.
- [ ] DJI: `gimbal` is lower case in `djiParser.js`, and plots only accept
      message names in upper case. Unconfirmed: no DJI log was tried.
- [ ] `AttitudeWidget.vue`: delete the unused `filteredData`.
- [ ] Test data: `HeliCopter-test.tlog` fails the tlog spec (fewer than
      50 attitude samples).

## Phase 6 — finish

- [ ] Last look at the whole app once the sidebar is done: spacing and fonts.
- [ ] Version 2.0.0 in `package.json` and tag `v2.0.0` at the merge.
- [ ] Docs: screenshots of the changes, from public logs only.
- [ ] Rebase `upgrade` onto the fork's `master` once it has `modernize`. Only
      `a68586b` (widgets fix) is missing here, and `upgrade` has its own
      version of it: conflicts expected in the file manager and
      `ParamViewer.vue`.
- [ ] Merge into the fork's `master` (publishes the GHCR image); rebuild
      the local container.
- [ ] Remove this `TODO.md` before the upstream PR.
- [ ] Open the upgrade PR upstream after #485 is merged.
- [ ] Switch `.gitmodules` back to Williangalvani/JsDataflashParser once
      its PR #26 is merged.

## Decisions pending (yours)

- [ ] Load Google Analytics only on plot.ardupilot.org, so dev servers,
      containers, forks and tests stop counting as visits (changes
      upstream behaviour).
- [ ] Tell ArduPilot that plot.ardupilot.org's nginx sends the app (about
      13 MB of JS) and the 3.5 MB terrain `layer.json` uncompressed:
      `gzip on` would cut it to about a third. Outside this repo.

## Improvements

- [ ] Guide to plot expressions for users: functions, `getParam()`,
      constants and examples.
- [ ] Add a rule in the 3D scene view to measure distances and angles.
- [ ] Add a linear compass visualizer in the 3D scene view for the drone.

## Later (fork issues)

- #1 submarine model scale
- #2 camera in the URL
- #3 model orientation
- #4 presets as objects
- #5 MagFit points
- #6 widget interpolation
- #7 MAVLink 2 signatures
- #8 compass widget
- #9 PX4 ULog
- #10 more axes and colors: the colors are done (10) and the axes stay at 6
