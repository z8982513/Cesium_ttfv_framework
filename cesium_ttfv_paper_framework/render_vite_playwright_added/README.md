# Cesium 3D Tiles TTFV Reproducible Measurement Framework

This project provides the reproducible measurement code for **A Reproducible Framework for Measuring Time-to-First-View in Cesium-Based 3D Tiles Visualization**. The goal is not to optimize Cesium runtime parameters. Instead, the framework provides a controlled and repeatable way to measure Time-to-First-View (TTFV) for 3D Tiles scenes under fixed camera poses, controlled cache policies, and predefined Cesium runtime configurations.

## What the framework measures

The framework reports two complementary endpoints:

- `TTFV_load`: the time from the controlled initialization timestamp `t0` to the first `Cesium3DTileset.allTilesLoaded` event.
- `TTFV_stable`: the time from `t0` to the first post-render frame that satisfies the stability criteria after `allTilesLoaded` has been observed.

The stable endpoint requires all of the following conditions to hold:

- The camera pose remains unchanged for `cameraStableFrames` consecutive post-render frames.
- `allTilesLoaded` has been observed.
- `pendingRequests = 0` and `processingTiles = 0`.
- The frame interval is no larger than `frameGuardMs`.
- The loading and frame-readiness conditions hold for `tileStableFrames` consecutive frames.

The screenshot completeness check is performed after `t_stable` is recorded and therefore does not move the endpoint later. It is used only as a validity filter for blank or severely incomplete views, not as a perceptual-quality metric. A run is accepted when the captured screenshot satisfies three fixed completeness conditions: the global non-background ratio is at least 1.0%, the grayscale variance in the central 50% × 50% region is at least 20, and the central non-background coverage is at least 0.5%. The non-background tests use an RGB distance threshold of `delta_b = 12` from the pre-loading background reference. These thresholds are fixed before the reported experiments and are applied unchanged to all tilesets and protocol variants.

## Implemented paper protocol

- Event tracking: listens to `Cesium3DTileset.allTilesLoaded` and `Cesium3DTileset.loadProgress`, with fallback support for the older `tileLoadProgressEvent` API.
- Fixed-camera replay: loads camera poses from `public/camera_poses.json`; if a pose is missing, the page falls back to `zoomTo` for debugging.
- Browser isolation: Playwright creates an isolated Chromium context for each cold-cache run. Warm-cache runs use a persistent context and perform a warm-up pass before measurement.
- Screenshot validity filtering: evaluates the global non-background ratio, central grayscale variance, and central non-background coverage after timing, using the fixed thresholds 1.0%, 20, and 0.5%, respectively.
- Invalid-run handling: timeouts, initialization failures, Playwright errors, and screenshot failures are written to JSONL and excluded from valid-run statistics.
- Statistical reporting: automatically reports the mean, sample standard deviation, coefficient of variation (CV), invalid-run ratio, and the gap between the all-only and stable endpoints.

## Project structure

```text
src/lib/ttfvProtocol.js        # Cesium-side TTFV protocol, event tracking, and stability checks
src/components/HelloWorld.vue  # Measurement page entry point
scripts/run-ttfv.cjs           # Playwright-based repeated experiment runner
scripts/ttfv-report.cjs        # Statistical report generator
scripts/lib/png-quality.cjs    # Dependency-free PNG screenshot completeness checker
scripts/ttfv-specs.json        # Dataset definitions, protocol parameters, and RQ1/RQ2/RQ3 settings
public/camera_poses.json       # Fixed camera poses
results/                       # Generated JSONL files, screenshots, traces, and reports
```

## Requirements

- Node.js 18 or later is recommended.
- Chromium must be installed for Playwright.
- The Vite development server must remain available during experiments.
- Tileset URLs in `scripts/ttfv-specs.json` must be reachable from the machine running the browser.

## Installation

```bash
npm install
npx playwright install chromium
```

## Start the measurement page

```bash
npm run dev
```

Keep the Vite server running at:

```text
http://localhost:13520/
```

Run the experiments from a second terminal.

## Run the paper experiments

```bash
# RQ1: repeatability comparison between the naive allTilesLoaded endpoint and the stable framework endpoint
npm run ttfv:rq1 -- --repetitions 10 --headless true

# RQ2: all-only versus stable endpoint gap under the same automated protocol
npm run ttfv:rq2 -- --repetitions 10 --headless true

# RQ3: sensitivity to cache policy, camera protocol, and Cesium runtime configuration
npm run ttfv:rq3 -- --repetitions 10 --headless true
```

You can also run a single approach manually:

```bash
npm run ttfv:naive -- --repetitions 10 --headless true
npm run ttfv:framework -- --repetitions 10 --headless true
```

## Generate reports

```bash
node scripts/ttfv-report.cjs --input results/rq1_results.jsonl
node scripts/ttfv-report.cjs --input results/rq2_results.jsonl
node scripts/ttfv-report.cjs --input results/rq3_results.jsonl
```

The report generator writes:

```text
results/ttfv_report.md
results/ttfv_stats.csv
results/ttfv_endpoint_gaps.csv
```

## Collect fixed camera poses

For formal experiments, each dataset should have a fixed camera pose in `public/camera_poses.json`. If a dataset entry is `null` or missing, collect a pose before running the final experiment:

```bash
npm run dev
# Open the following URL in a browser:
# http://localhost:13520/?mode=pose&dataset=small&tilesetUrl=<your tileset.json URL>
```

Adjust the view to the fixed camera pose required by the experiment, click `Print Camera Pose`, and copy the `CAMERA_POSE` object from the browser console into `public/camera_poses.json` under the matching dataset key.

Example:

```json
{
  "small": {
    "position": { "x": 1, "y": 2, "z": 3 },
    "heading": 0,
    "pitch": -0.5,
    "roll": 0
  }
}
```

## Configure datasets and experiment parameters

Edit `scripts/ttfv-specs.json`:

```json
{
  "datasets": [
    {
      "name": "AGI_HQ",
      "url": "http://localhost:8000/agi_hq/tileset.json",
      "cameraPoseKey": "AGI_HQ"
    }
  ],
  "configurations": {
    "baseline": {
      "label": "P1 cold+fixed",
      "cachePolicy": "cold",
      "cameraMode": "fixed",
      "cesiumOptions": { "maximumScreenSpaceError": 16 }
    }
  }
}
```

The `cameraPoseKey` value should match the corresponding key in `public/camera_poses.json`.

## Important query parameters

The measurement page accepts the following query parameters:

| Parameter | Meaning |
|---|---|
| `mode` | `pose`, `adhoc`, `naive`, `all-only`, or `framework` |
| `dataset` | Dataset key used to load the camera pose |
| `tilesetUrl` | URL of the target `tileset.json` |
| `cameraMode` | `fixed` or `varied` |
| `cesiumOptions` | JSON-encoded Cesium 3D Tileset options |
| `cameraStableFrames` | Required consecutive camera-stable frames |
| `tileStableFrames` | Required consecutive loading-stable frames |
| `frameGuardMs` | Maximum allowed post-render frame interval |
| `timeoutMs` | Measurement timeout in milliseconds |
| `useParamServer` | Set to `1` to merge options from `http://localhost:13521/api/data` |

## Screenshot completeness thresholds

The default screenshot thresholds are defined in `scripts/ttfv-specs.json` under `protocolDefaults.screenshotThresholds`:

```json
{
  "nonBackgroundPixelRatio": 0.01,
  "centralVariance": 20,
  "centralNonBackgroundRatio": 0.005,
  "backgroundTolerance": 12,
  "backgroundRgb": [0, 0, 0]
}
```

The screenshot is captured only after the timing endpoint has already been returned by the page. Therefore, the completeness check can invalidate a run, but it cannot delay or redefine `t_stable`.

## Output fields

Each line in the JSONL output represents one run. Key fields include:

- `ttfv_load_s`: `t_all - t0`, in seconds.
- `ttfv_stable_s`: `t_stable - t0`, in seconds.
- `ttfv_s`: the primary endpoint for the current approach; stable for `framework`, load for `naive` and `all-only`.
- `endpoint_gap_s`: `t_stable - t_all`, in seconds.
- `event_trace`: `allTilesLoaded` and `loadProgress` events.
- `frame_trace`: post-render frame intervals, camera-stability counts, and loading state.
- `screenshot_quality`: screenshot completeness metrics.
- `status` / `invalid_reason`: run validity and failure reason.

## Notes for formal paper experiments

1. The paper protocol requires fixed-camera replay. `zoomTo` is useful for debugging, but it should not be used as evidence for the final fixed-view experiments.
2. DevTools ad-hoc measurement is a manual baseline. This project provides automated `naive`, `all-only`, and `framework` measurements. To reproduce a DevTools column, record it manually and merge the results separately.
3. Screenshot thresholds should be fixed using pilot screenshots before the formal experiments. They should not be tuned repeatedly based on the resulting TTFV values.
4. For multi-machine experiments, keep the browser, server, Cesium version, viewport, cache policy, and camera pose consistent across machines. When comparing machines, report the machine identity as an experimental factor rather than mixing all runs into a single-machine statistic.
5. If the tilesets are served from a local static server, keep all machines on the same local area network and use the same server address to reduce uncontrolled network variation.
