# Run RQ1 with Playwright in the Vue + Cesium Project

This document describes the legacy RQ1 workflow. The recommended paper-oriented runner is `scripts/run-ttfv.cjs`, but the old script names are still kept as wrappers for convenience.

## 1. Install dependencies

```bash
npm install
npx playwright install chromium
```

## 2. Start the Vite page

Open the first terminal:

```bash
npm run dev
```

The default address is:

```text
http://localhost:13520/
```

## 3. Check that the page opens correctly

Open this URL in a browser:

```text
http://localhost:13520/?type=load&mode=naive&playwright=1&dataset=small&run_id=1&useParamServer=0
```

The browser console should print:

```text
RQ1_RESULT={...}
```

## 4. Run the Playwright automated experiment

Open a second terminal:

```bash
npm run rq1:naive -- --out results/naive_results.jsonl
npm run rq1:framework -- --out results/framework_results.jsonl
```

If `--out` is omitted, both wrapper commands use the default `results/rq1_results.jsonl`, and the second command may overwrite the first output. With the explicit `--out` values above, the output files are written to:

```text
results/naive_results.jsonl
results/framework_results.jsonl
results/screenshots/*.png
results/traces/*.json
```

## 5. Modify the dataset list

Edit:

```text
scripts/rq1-datasets.json
```

Expected format:

```json
[
  {
    "name": "small",
    "url": "http://fzzt.fzjhdn.com:19005/model/t0tmk7d0N/tileset.json"
  },
  {
    "name": "middle",
    "url": "http://fzzt.fzjhdn.com:19005/model/zrZ6KKuk/tileset.json"
  }
]
```

## 6. Set a fixed camera pose

Open:

```text
http://localhost:13520/?mode=pose&dataset=small&tilesetUrl=http%3A%2F%2Ffzzt.fzjhdn.com%3A19005%2Fmodel%2Ft0tmk7d0N%2Ftileset.json
```

After adjusting the view, click `Print Camera Pose` in the upper-left corner. Copy the `CAMERA_POSE=...` object from the browser console into:

```text
public/camera_poses.json
```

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

## 7. DevTools ad-hoc URL

```bash
npm run rq1:adhoc-urls
```

Open the printed URL manually, then copy the `RQ1_RESULT={...}` object from the browser console into `results/adhoc_results.jsonl`.

## Notes

- Playwright is not embedded in the Vue page. It runs from `scripts/run-rq1.cjs`, which forwards to `scripts/run-ttfv.cjs`.
- The Vue page measures Cesium TTFV and stores the result in `window.__RESULT__`.
- Playwright opens the page, waits for `window.__RESULT__`, captures a screenshot, and writes a JSONL record.
- `useParamServer=0` means the run does not depend on the old parameter service at `http://localhost:13521/api/data`. Set it to `1` only if the optimization parameter service is still needed.
- The previous page implementation is kept as `src/components/HelloWorld.original.vue`.
