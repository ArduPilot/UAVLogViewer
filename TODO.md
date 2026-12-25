# TODO — `upgrade` branch

What is left to do. What is done is in [`CHANGELOG.md`](CHANGELOG.md). The upgrade
itself, the reorganization of `src/` and the shared tool windows are done; next
come the visual consistency, the optimization and the 2.0.0 release.

---

## UI consistency backlog

- [ ] Radii that are not the standard's 4 px: sidebar tabs (30 px), icons
      (50 px) and file list (15 px); some controls of the 3D view, MagFit
      and the parameter window (3 px).
- [ ] Hover animation consistency: PlotSetup uses `background-color`
      `0.15 s ease`. Sidebar buttons glow in 0.5–1 s, 3D toolbar buttons
      fade colour in 1 s, Cesium's own buttons change instantly. Pick one
      timing for all.
- [ ] Sidebar wiki icon: it is Wikipedia's W, but it links to the ArduPilot wiki.
- [ ] Drop zone text: does not mention DJI `.txt` logs, and the text
      touches the box's right border.
- [ ] The message window is empty until the time moves: it starts at time 0
      and shows only earlier messages.
- [ ] `?plots=` with an instance the log lacks (e.g. `GPS[0]`) shows a
      blocking `alert()`: use a non-blocking message.
- [ ] `TxInputsViewer.vue` has a green window with 20 px corners, but
      `docs/ui-standard.md` allows no exceptions: use the common shell, or
      write the exception in the standard.
- [ ] The standard says Cesium's toolbar is not touched, but
      `CesiumViewer.vue` changes it: decide which one is right.
- [ ] Make animations consistent between sidebar menus — right now they
      all differ.
- [ ] Scope the large `<style>` block in `Sidebar.vue`. It is currently
      unscoped, so every rule leaks app-wide. The `.nav-side-menu li a i`
      rule (meant for the tabholder) gives 40 px of footprint to every
      `<li><a><i>` inside the sidebar, which broke the TreeMenu and
      MessageMenu carets and required local `.section i` overrides. Fix:
      give the icons that need the space their own rule and delete this one
      (narrowing it to `.tabholder a i` would change the tabs). Then move
      each remaining rule to its component before making the block
      `<style scoped>`: some may style PlotSetup, MessageMenu or TreeMenu.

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
- [ ] Split the 2700-line `CesiumViewer.vue` into modules. This also
      clears SonarQube's leftovers there: the bathymetry functions with
      8–9 parameters and an `await` inside a loop.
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
- [ ] Rename `SideBarFileManager.vue` to `FileManager.vue`: it is in
      `features/loader/` since the reorganization.
- [ ] Test data: `HeliCopter-test.tlog` fails the tlog spec (fewer than
      50 attitude samples).

## Phase 6 — finish

- [ ] Minor visual rework (the consistency items above belong here):
      spacing, colours, buttons, fonts.
- [ ] Version 2.0.0 in `package.json` and tag `v2.0.0` at the merge.
- [ ] Docs: screenshots of the changes, from public logs only.
- [ ] Rebase `upgrade` onto the fork's `master` once it has `modernize`
      (`a68586b` widgets fix; the other two commits are in `upgrade` too);
      conflicts expected in `SideBarFileManager.vue` and `ParamViewer.vue`.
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
- [ ] EKF helper: show true and false on a green or red background (today
      it is plain text).
- [ ] Search tool should allow searching through instance indices like
      `GPS[0]` or `CTUN`.
- [ ] Fix the load-file window: currently doesn't filter to `*.tlog` /
      `*.bin`.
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
