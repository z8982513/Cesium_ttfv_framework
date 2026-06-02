# Cesium 3D Tiles AOP-TTFV Reproducible Experiment Framework

This project supports the paper **A Reproducible Framework for Measuring Time-to-First-View in Cesium-Based 3D Tiles Visualization**. It adds a non-intrusive TTFV measurement mechanism based on the idea of aspect-oriented programming (AOP). The framework measures the time from controlled initialization to the formation of a stable first view for a 3D Tiles scene under a fixed camera pose. It does not measure FPS, GPU frame time, or the rendering cost of a single frame.

## Current Implementation

- `TTFV_AOP`: Playwright injects an AOP runtime probe before the page loads. The probe wraps selected Cesium runtime paths in the browser context and detects the stable first-view endpoint during post-render frames.
- The framework does not use `allTilesLoaded` as the final TTFV endpoint, nor as a prerequisite for the stable endpoint.
- `naive` / `all-only` is retained as the event-based baseline for comparison with the AOP-stable endpoint.
- The AOP probe observes `Scene.render`, `PrimitiveCollection.add`, `Cesium3DTileset.update`, `Cesium3DTileset.fromUrl`, `tileVisible`, and `tilesLoaded`.
- The stable condition requires the camera state to remain stable for `kc` consecutive frames, the tileset readiness state to remain stable for `kt` consecutive frames, the inter-frame interval to be less than `tau_f`, and visible 3D Tiles evidence to have been observed.
- The screenshot completeness check is performed after the TTFV endpoint is recorded. It is only used as a validity filter for abnormal visual runs and does not delay the endpoint.

## Directory Layout

```text
src/components/HelloWorld.vue      # Test-page entry. In aop-framework mode, it only initializes the target Cesium scene.
src/lib/ttfvProtocol.js            # Cesium scene, camera, naive event baseline, and legacy stable-protocol utilities.
scripts/lib/aop-ttfv-probe.cjs     # Non-intrusive AOP TTFV probe injected by Playwright.
scripts/run-ttfv.cjs               # Playwright-based repeated experiments. Framework mode injects the AOP probe automatically.
scripts/ttfv-report.cjs            # Reports mean, standard deviation, CV, event endpoint, and AOP-stable endpoint gap.
scripts/lib/png-quality.cjs        # PNG screenshot completeness checker.
scripts/ttfv-specs.json            # Dataset, protocol, and RQ1/RQ2/RQ3 configurations.
public/camera_poses.json           # Fixed camera poses.
results/                           # Generated JSONL files, screenshots, traces, and reports.
```

## Installation and Startup

```bash
npm install
npm run dev
```

Keep the Vite service running at:

```text
http://localhost:13520/
```

## Running Experiments

```bash
# RQ1: repeatability comparison between the naive event baseline and the AOP framework
npm run ttfv:rq1 -- --repetitions 10 --headless true

# RQ2: endpoint gap between the event endpoint and the AOP-stable endpoint
npm run ttfv:rq2 -- --repetitions 10 --headless true

# RQ3: sensitivity to cache state, camera protocol, PODL preset, and boundary-stress preset
npm run ttfv:rq3 -- --repetitions 10 --headless true
```

You can also run each approach separately:

```bash
npm run ttfv:event -- --repetitions 10 --headless true
npm run ttfv:aop -- --repetitions 10 --headless true
```

Generate reports with:

```bash
node scripts/ttfv-report.cjs --input results/rq1_results.jsonl
node scripts/ttfv-report.cjs --input results/rq2_results.jsonl
node scripts/ttfv-report.cjs --input results/rq3_results.jsonl
```

Report outputs:

```text
results/ttfv_report.md
results/ttfv_stats.csv
results/ttfv_endpoint_gaps.csv
```

## How the AOP Framework Runs

In Playwright, the `framework` approach is automatically mapped to the page parameter `mode=aop-framework`. The page only creates the Cesium viewer, loads the tileset, and applies the fixed camera pose. It no longer waits for `allTilesLoaded`. The injected `__AOP_TTFV__` probe records the stable TTFV endpoint and returns the result to `scripts/run-ttfv.cjs`.

Output fields:

- `ttfv_s`: the primary endpoint of the current approach. For the framework approach, this is AOP-stable TTFV.
- `ttfv_stable_s`: the difference between the AOP-stable endpoint and `t0`.
- `ttfv_endpoint`: `aop_stable` for the framework approach.
- `aop_probe`: internal probe state and post-render trace.
- `ttfv_load_s`: empty in framework mode; in naive/all-only mode, it stores the event endpoint time.

## Capturing Fixed Camera Poses

```bash
npm run dev
```

Open the following URL in the browser:

```text
http://localhost:13520/?mode=pose&dataset=small&tilesetUrl=<your tileset.json URL>
```

Adjust the view to the fixed camera pose required by the paper, click `Print Camera Pose`, and copy the console output `CAMERA_POSE` into:

```text
public/camera_poses.json
```

## Custom Datasets and Parameters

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

The key names in `public/camera_poses.json` should be consistent with `cameraPoseKey`.

## Notes

1. The AOP probe does not use `allTilesLoaded` to determine the framework TTFV endpoint. `allTilesLoaded` is retained only for the naive/all-only baseline.
2. Because this project imports Cesium through Vite ESM, the test page exposes the Cesium runtime object in `aop-framework` mode so that the injected Playwright probe can complete runtime wrapping. This step is usually unnecessary for third-party applications that expose Cesium globally.
3. Formal paper experiments must use fixed camera poses. `zoomTo` should only be used for debugging.
4. The screenshot thresholds follow the paper setting: global non-background ratio >= 1.0%, central variance >= 20, central non-background coverage >= 0.5%, and background RGB distance threshold = 12.
