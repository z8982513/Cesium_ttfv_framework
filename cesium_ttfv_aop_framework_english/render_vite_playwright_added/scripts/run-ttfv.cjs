const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { computeImageQuality } = require('./lib/png-quality.cjs');
const { buildAopTtfvProbeScript } = require('./lib/aop-ttfv-probe.cjs');

function argValue(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  return fallback;
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function safeName(name) {
  return String(name).replace(/[^a-zA-Z0-9_-]+/g, '_');
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function loadSpec() {
  const specPath = path.resolve(argValue('spec', path.join(__dirname, 'ttfv-specs.json')));
  const spec = readJson(specPath);
  spec.__path = specPath;
  return spec;
}

function pickDatasets(spec) {
  const only = argValue('datasets', null);
  const datasets = spec.datasets || [];
  if (!only) return datasets;
  const set = new Set(only.split(',').map(x => x.trim()).filter(Boolean));
  return datasets.filter(d => set.has(d.name));
}

function buildGroups(spec) {
  const experiment = argValue('experiment', 'rq1');
  const modeArg = argValue('mode', null);
  const configArg = argValue('configuration', 'baseline');
  const configurations = spec.configurations || {};

  if (modeArg) {
    return [{ approach: modeArg, configuration: configArg }];
  }

  const groups = (spec.experiments && spec.experiments[experiment]) || null;
  if (!groups) {
    throw new Error(`Unknown experiment '${experiment}'. Available: ${Object.keys(spec.experiments || {}).join(', ')}`);
  }
  for (const group of groups) {
    if (!configurations[group.configuration]) throw new Error(`Missing configuration '${group.configuration}' in spec.`);
  }
  return groups;
}


function isAopFrameworkApproach(group) {
  return group && (group.approach === 'framework' || group.approach === 'aop-framework');
}

function browserLaunchOptions(headless) {
  return {
    channel: hasFlag('chromium') ? undefined : 'chrome',
    headless,
    args: [
      '--disable-application-cache',
      '--disable-background-networking',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--autoplay-policy=no-user-gesture-required',
    ],
  };
}

async function createBrowserContext({ cachePolicy, viewport, headless, warmKey }) {
  if (cachePolicy === 'warm') {
    const userDataDir = path.resolve('results', '.warm-browser-cache', safeName(warmKey));
    ensureDir(userDataDir);
    const context = await chromium.launchPersistentContext(userDataDir, {
      ...browserLaunchOptions(headless),
      viewport,
      ignoreHTTPSErrors: true,
    });
    return { context, browser: null, persistent: true };
  }

  const browser = await chromium.launch(browserLaunchOptions(headless));
  const context = await browser.newContext({ viewport, ignoreHTTPSErrors: true });
  await context.clearCookies();
  await context.route('**/*', async route => {
    const headers = {
      ...route.request().headers(),
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache',
    };
    await route.continue({ headers });
  });
  return { context, browser, persistent: false };
}

function buildUrl({ baseUrl, dataset, group, config, runId, protocol }) {
  const url = new URL(baseUrl);
  url.searchParams.set('type', 'load');
  url.searchParams.set('playwright', '1');
  const pageMode = isAopFrameworkApproach(group) ? 'aop-framework' : group.approach;
  url.searchParams.set('mode', pageMode);
  if (isAopFrameworkApproach(group)) url.searchParams.set('aopTtfv', '1');
  url.searchParams.set('dataset', dataset.cameraPoseKey || dataset.name);
  url.searchParams.set('datasetName', dataset.name);
  url.searchParams.set('run_id', String(runId));
  url.searchParams.set('tilesetUrl', dataset.url);
  url.searchParams.set('cameraMode', config.cameraMode || 'fixed');
  url.searchParams.set('cesiumOptions', JSON.stringify(config.cesiumOptions || {}));
  url.searchParams.set('cameraStableFrames', String(protocol.cameraStableFrames));
  url.searchParams.set('tileStableFrames', String(protocol.tileStableFrames));
  url.searchParams.set('frameGuardMs', String(protocol.frameGuardMs));
  url.searchParams.set('timeoutMs', String(protocol.timeoutMs));
  url.searchParams.set('useParamServer', argValue('useParamServer', '0'));
  if ((config.cachePolicy || 'cold') === 'cold') url.searchParams.set('ts', String(Date.now()));
  return url.toString();
}

function normalizeResult(result, { experiment, dataset, group, config, configName, runId }) {
  const normalized = result || {};
  normalized.experiment = experiment;
  if (normalized.run_id === undefined || normalized.run_id === null) normalized.run_id = runId;
  normalized.dataset = dataset.name;
  normalized.dataset_url = dataset.url;
  normalized.configuration = configName;
  normalized.setting = config.label || configName;
  normalized.cache_policy = config.cachePolicy || 'cold';
  normalized.camera_mode = config.cameraMode || normalized.camera_mode || 'fixed';
  normalized.approach = group.approach === 'framework' ? 'framework' : group.approach;
  return normalized;
}

async function runPageOnce({ context, baseUrl, dataset, group, config, configName, runId, protocol, timeoutMs, outDirs, experiment }) {
  const page = await context.newPage();
  if (isAopFrameworkApproach(group)) {
    await page.addInitScript({
      content: buildAopTtfvProbeScript({
        cameraStableFrames: protocol.cameraStableFrames,
        tileStableFrames: protocol.tileStableFrames,
        frameGuardMs: protocol.frameGuardMs,
        timeoutMs,
      }),
    });
  }
  const consoleLines = [];
  page.on('console', msg => {
    const text = msg.text();
    consoleLines.push({ type: msg.type(), text, t: new Date().toISOString() });
    if (text.includes('TTFV_RESULT=') || text.includes('RQ1_RESULT=') || text.includes('Rendering time')) {
      console.log(`[browser][${dataset.name}][${group.approach}][${configName}][run ${runId}] ${text}`);
    }
  });
  page.on('pageerror', error => consoleLines.push({ type: 'pageerror', text: String(error.message || error), t: new Date().toISOString() }));

  const url = buildUrl({ baseUrl, dataset, group, config, runId, protocol });
  let result;
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (isAopFrameworkApproach(group)) {
      await page.waitForFunction(() => window.__AOP_TTFV__ && window.__AOP_TTFV__.result !== null, { timeout: timeoutMs + 10000 });
      const probeResult = await page.evaluate(() => window.__AOP_TTFV__.result);
      result = normalizeResult({
        status: 'valid',
        run_id: runId,
        t0: probeResult.t0,
        t_all: null,
        t_stable: probeResult.t_stable ?? probeResult.tStable,
        ttfv_load_ms: null,
        ttfv_load_s: null,
        ttfv_stable_ms: probeResult.ttfv_stable_ms ?? probeResult.ttfv_ms,
        ttfv_stable_s: probeResult.ttfv_stable_s ?? probeResult.ttfv_s,
        ttfv_ms: probeResult.ttfv_ms,
        ttfv_s: probeResult.ttfv_s,
        endpoint_gap_ms: null,
        endpoint_gap_s: null,
        ttfv_endpoint: probeResult.ttfv_endpoint || 'aop_stable',
        aop_probe: probeResult,
        timestamp: new Date().toISOString(),
      }, { experiment, dataset, group, config, configName, runId });
    } else {
      await page.waitForFunction(() => window.__RESULT__ !== null, { timeout: timeoutMs + 10000 });
      result = await page.evaluate(() => window.__RESULT__);
      result = normalizeResult(result, { experiment, dataset, group, config, configName, runId });
    }
  } catch (error) {
    result = normalizeResult({
      status: 'invalid',
      invalid_reason: 'playwright_error',
      error_message: String(error.message || error),
      ttfv_s: null,
      run_id: runId,
      timestamp: new Date().toISOString(),
      playwright_console_tail: consoleLines.slice(-30),
    }, { experiment, dataset, group, config, configName, runId });
  }

  const shotName = `${safeName(experiment)}_${safeName(dataset.name)}_${safeName(group.approach)}_${safeName(configName)}_${runId}.png`;
  const screenshotPath = path.join(outDirs.screenshots, shotName);
  try {
    await page.screenshot({ path: screenshotPath, fullPage: false });
    result.screenshot_path = screenshotPath.replace(/\\/g, '/');
    const thresholds = protocol.screenshotThresholds || {};
    const quality = computeImageQuality(screenshotPath, thresholds);
    result.screenshot_quality = quality;
    if (result.status === 'valid' && !quality.passed) {
      result.status = 'invalid';
      result.invalid_reason = 'screenshot_incomplete';
    }
  } catch (error) {
    result.screenshot_error = String(error.message || error);
    if (result.status === 'valid') {
      result.status = 'invalid';
      result.invalid_reason = 'screenshot_check_failed';
    }
  }

  const traceName = `${safeName(experiment)}_${safeName(dataset.name)}_${safeName(group.approach)}_${safeName(configName)}_${runId}.json`;
  const tracePath = path.join(outDirs.traces, traceName);
  fs.writeFileSync(tracePath, JSON.stringify({ result, consoleLines }, null, 2), 'utf-8');
  result.trace_path = tracePath.replace(/\\/g, '/');

  await page.close().catch(() => {});
  return result;
}

async function warmCacheIfNeeded({ context, baseUrl, dataset, group, config, configName, protocol, timeoutMs, experiment }) {
  if ((config.cachePolicy || 'cold') !== 'warm') return;
  const page = await context.newPage();
  if (isAopFrameworkApproach(group)) {
    await page.addInitScript({
      content: buildAopTtfvProbeScript({
        cameraStableFrames: protocol.cameraStableFrames,
        tileStableFrames: protocol.tileStableFrames,
        frameGuardMs: protocol.frameGuardMs,
        timeoutMs,
      }),
    });
  }
  const url = buildUrl({ baseUrl, dataset, group, config, runId: 0, protocol });
  console.log(`Warm-up cache: dataset=${dataset.name}, approach=${group.approach}, configuration=${configName}`);
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (isAopFrameworkApproach(group)) {
      await page.waitForFunction(() => window.__AOP_TTFV__ && window.__AOP_TTFV__.result !== null, { timeout: timeoutMs + 10000 });
    } else {
      await page.waitForFunction(() => window.__RESULT__ !== null, { timeout: timeoutMs + 10000 });
    }
  } catch (error) {
    console.warn(`Warm-up failed: ${error.message || error}`);
  } finally {
    await page.close().catch(() => {});
  }
}

async function closeContextBundle(bundle) {
  await bundle.context.close().catch(() => {});
  if (bundle.browser) await bundle.browser.close().catch(() => {});
}

(async () => {
  const spec = loadSpec();
  const experiment = argValue('experiment', 'rq1');
  const repetitions = Number(argValue('repetitions', '10'));
  const baseUrl = argValue('baseUrl', 'http://localhost:13520/');
  const timeoutMs = Number(argValue('timeoutMs', String(spec.protocolDefaults?.timeoutMs || 120000)));
  const headless = argValue('headless', 'false') === 'true';
  const datasets = pickDatasets(spec);
  const groups = buildGroups(spec);
  const protocol = {
    ...(spec.protocolDefaults || {}),
    timeoutMs,
  };
  const viewport = protocol.viewport || { width: 1920, height: 1080 };

  ensureDir('results');
  const outPath = argValue('out', path.join('results', `${experiment}_results.jsonl`));
  const outDirs = {
    screenshots: path.join('results', 'screenshots'),
    traces: path.join('results', 'traces'),
  };
  ensureDir(outDirs.screenshots);
  ensureDir(outDirs.traces);
  fs.writeFileSync(outPath, '', 'utf-8');

  console.log(`Spec: ${spec.__path}`);
  console.log(`Experiment: ${experiment}`);
  console.log(`Base URL: ${baseUrl}`);
  console.log(`Repetitions: ${repetitions}`);
  console.log(`Datasets: ${datasets.map(d => d.name).join(', ')}`);
  console.log(`Groups: ${groups.map(g => `${g.approach}/${g.configuration}`).join(', ')}`);

  for (const dataset of datasets) {
    for (const group of groups) {
      const configName = group.configuration;
      const config = spec.configurations[configName];
      const cachePolicy = config.cachePolicy || 'cold';
      const warmKey = `${dataset.name}_${group.approach}_${configName}`;
      let sharedBundle = null;

      if (cachePolicy === 'warm') {
        sharedBundle = await createBrowserContext({ cachePolicy, viewport, headless, warmKey });
        await warmCacheIfNeeded({ context: sharedBundle.context, baseUrl, dataset, group, config, configName, protocol, timeoutMs, experiment });
      }

      for (let runId = 1; runId <= repetitions; runId++) {
        console.log(`\nRunning: experiment=${experiment}, dataset=${dataset.name}, approach=${group.approach}, configuration=${configName}, run=${runId}/${repetitions}`);
        const bundle = sharedBundle || await createBrowserContext({ cachePolicy, viewport, headless, warmKey });
        const result = await runPageOnce({
          context: bundle.context,
          baseUrl,
          dataset,
          group,
          config,
          configName,
          runId,
          protocol,
          timeoutMs,
          outDirs,
          experiment,
        });
        console.log({
          dataset: result.dataset,
          approach: result.approach,
          configuration: result.configuration,
          run_id: result.run_id,
          status: result.status,
          ttfv_s: result.ttfv_s,
          ttfv_load_s: result.ttfv_load_s,
          ttfv_stable_s: result.ttfv_stable_s,
          invalid_reason: result.invalid_reason,
          error_message: result.error_message,
          trace_path: result.trace_path,
        });
        fs.appendFileSync(outPath, JSON.stringify(result) + '\n', 'utf-8');
        if (!sharedBundle) await closeContextBundle(bundle);
      }

      if (sharedBundle) await closeContextBundle(sharedBundle);
    }
  }

  console.log(`\nSaved: ${outPath}`);
  console.log(`Next: node scripts/ttfv-report.cjs --input ${outPath}`);
})().catch(error => {
  console.error(error);
  process.exit(1);
});
