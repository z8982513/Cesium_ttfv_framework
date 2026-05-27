# Operational TTFV Protocol Mapping

This document explains how the implementation maps to the paper protocol.

## Test case

The paper test case `C = <D, V, P, R>` is mapped in the code as follows:

- `D`: `datasets[].url` in `scripts/ttfv-specs.json`.
- `V`: the fixed camera pose in `public/camera_poses.json`, or a positive-control perturbation when `cameraMode=varied`.
- `P`: `configurations.*.cesiumOptions`.
- `R`: `protocolDefaults`, cache policy, Playwright browser context, repetition count, screenshot thresholds, and timeout.

## Timing origin

`src/components/HelloWorld.vue` records `t0 = performance.now()` immediately before creating the target Cesium Viewer and tileset. At this point, the test page and measurement hooks are ready, but the target 3D Tiles scene has not yet been initialized.

## Engine endpoint

`src/lib/ttfvProtocol.js#createTilesetTracker` listens to:

- `tileset.allTilesLoaded`
- `tileset.loadProgress`, with fallback support for `tileset.tileLoadProgressEvent`

The first `allTilesLoaded` event defines `t_all`, and the implementation outputs `ttfv_load_s = (t_all - t0) / 1000`.

## Stable endpoint

`waitStableFirstView` samples the scene on each `scene.postRender` frame. The default stability conditions are:

- The camera pose is unchanged for `kc = 5` consecutive frames.
- `allTilesLoaded` has been observed.
- `pendingRequests = 0` and `processingTiles = 0`.
- The frame interval is less than or equal to `tau_f = 100 ms`.
- The above loading and frame-readiness conditions hold for `kt = 5` consecutive frames.

When these conditions are satisfied, the implementation records `t_stable` and outputs `ttfv_stable_s`.

## Screenshot validity

After the page has returned its timestamp, `run-ttfv.cjs` captures a screenshot and checks it with `scripts/lib/png-quality.cjs`. The check is performed after `t_stable` has already been recorded, so it does not move the endpoint later. It is used only as a validity filter for blank or severely incomplete views, not as a perceptual-quality metric.

A run is accepted only when all three fixed completeness conditions are satisfied:

- global non-background ratio >= 1.0%
- grayscale variance in the central 50% x 50% region >= 20
- central non-background coverage >= 0.5%

The non-background tests use an RGB distance threshold of `delta_b = 12` from the pre-loading background reference. The default reference is `[0, 0, 0]`, matching the pre-loading black background used by the measurement page. The thresholds are fixed before the reported experiments and are applied unchanged to all tilesets and protocol variants.

If the check fails, the run is marked as `screenshot_incomplete` and excluded from valid-run statistics.

## Statistical reporting

`ttfv-report.cjs` computes the following values for valid runs:

- mean
- sample standard deviation
- CV (%)
- invalid-run ratio
- stable versus all-only endpoint gap

Invalid runs are written to the report but are excluded from the mean, standard deviation, and CV calculations.
