# AOP-Based Operational TTFV Protocol Mapping

This document describes the correspondence between the current code and the AOP-TTFV protocol used in the paper.

## Test Case

The test case `C = <T, V, P, R>` in the paper is mapped to the code as follows:

- `T`: `datasets[].url` in `scripts/ttfv-specs.json`
- `V`: the fixed camera pose in `public/camera_poses.json`, or the controlled perturbation specified by `cameraMode=varied`
- `P`: `configurations.*.cesiumOptions`
- `R`: `protocolDefaults`, cache policy, Playwright context, repetition count, screenshot thresholds, and timeout

## Timing Origin

In the `framework` approach, Playwright injects `scripts/lib/aop-ttfv-probe.cjs` before the page loads. After the test page enters `aop-framework` mode, it calls the AOP probe's `markStart` before creating the target Cesium Viewer and tileset, thereby recording `t0`. At this point, the page and the AOP probe are ready, but the target scene has not been initialized.

## AOP-Stable Endpoint

The AOP probe wraps the following Cesium runtime paths in the browser context:

- `Scene.render`
- `PrimitiveCollection.add`
- `Cesium3DTileset.update`
- `Cesium3DTileset.fromUrl`
- `tileVisible`
- `tilesLoaded`

The probe does not use `allTilesLoaded` as the framework endpoint, nor does it use it as a prerequisite for the stable endpoint. During each post-render frame, the probe samples:

- camera signature
- frame interval
- registered tileset count
- visible-tile evidence
- per-tileset `tilesLoaded` readiness

The default stability conditions are:

- the camera pose remains unchanged for `kc = 5` consecutive frames
- at least one visible tile has been observed
- `tilesLoaded` is true for all active tilesets
- the tile-readiness condition holds for `kt = 5` consecutive frames
- frame interval <= `tau_f = 100 ms`

Once these conditions are satisfied, the probe records `t_stable` and outputs:

```text
TTFV_AOP = t_stable - t0
```

## Event Baseline

The `naive` / `all-only` approach still records the event endpoint through `src/lib/ttfvProtocol.js#createTilesetTracker`. It is used for comparison with the AOP-stable endpoint. The event baseline is not the endpoint rule of the framework.

## Screenshot Validity

After the page has returned a timestamp, `run-ttfv.cjs` captures a screenshot and checks it with `scripts/lib/png-quality.cjs`:

- global non-background ratio >= 1.0%
- central grayscale variance >= 20
- central non-background coverage >= 0.5%
- background RGB distance threshold = 12

This check does not change `t_stable`. Runs that fail the check are marked as `screenshot_incomplete` and excluded from statistics.

## Statistical Reporting

`ttfv-report.cjs` computes the following values for valid runs:

- mean
- sample standard deviation
- CV (%)
- invalid-run ratio
- event endpoint and AOP-stable endpoint gap

Invalid runs are written to the report but are excluded from the mean, standard deviation, and CV calculations.
