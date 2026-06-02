# Playwright RQ1 Running Guide

The current RQ1 setup uses two automated endpoints:

- `naive`: the event baseline, which records the native event endpoint.
- `framework`: the AOP-stable endpoint. Playwright injects `scripts/lib/aop-ttfv-probe.cjs` before the page loads and does not use `allTilesLoaded` to determine TTFV.

## 1. Install Dependencies

```bash
npm install
npx playwright install chromium
```

## 2. Start the Vite Page

```bash
npm run dev
```

Default address:

```text
http://localhost:13520/
```

## 3. Run RQ1

```bash
npm run ttfv:rq1 -- --repetitions 10 --headless true
```

Outputs:

```text
results/rq1_results.jsonl
results/screenshots/*.png
results/traces/*.json
```

## 4. Run the Event Baseline or AOP Framework Separately

```bash
npm run ttfv:event -- --repetitions 10 --headless true
npm run ttfv:aop -- --repetitions 10 --headless true
```

## 5. Generate Reports

```bash
node scripts/ttfv-report.cjs --input results/rq1_results.jsonl
```

The following files will be generated:

```text
results/ttfv_report.md
results/ttfv_stats.csv
results/ttfv_endpoint_gaps.csv
```

## 6. Fixed Camera Pose

Open:

```text
http://localhost:13520/?mode=pose&dataset=small&tilesetUrl=<tileset.json URL>
```

After adjusting the view, click `Print Camera Pose` and save the `CAMERA_POSE=...` output from the console to:

```text
public/camera_poses.json
```
