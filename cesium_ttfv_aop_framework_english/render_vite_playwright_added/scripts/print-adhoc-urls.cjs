const fs = require('fs');
const path = require('path');

function argValue(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  return fallback;
}

const specPath = path.resolve(argValue('spec', path.join(__dirname, 'ttfv-specs.json')));
const spec = JSON.parse(fs.readFileSync(specPath, 'utf-8'));
const datasets = spec.datasets || [];
const config = spec.configurations?.baseline || { cameraMode: 'fixed', cesiumOptions: {} };
const baseUrl = argValue('baseUrl', 'http://localhost:13520/');
const repetitions = Number(argValue('repetitions', '10'));

for (const dataset of datasets) {
  console.log(`\n# ${dataset.name}`);
  for (let runId = 1; runId <= repetitions; runId++) {
    const url = new URL(baseUrl);
    url.searchParams.set('type', 'load');
    url.searchParams.set('mode', 'adhoc');
    url.searchParams.set('dataset', dataset.cameraPoseKey || dataset.name);
    url.searchParams.set('run_id', String(runId));
    url.searchParams.set('tilesetUrl', dataset.url);
    url.searchParams.set('cameraMode', config.cameraMode || 'fixed');
    url.searchParams.set('cesiumOptions', JSON.stringify(config.cesiumOptions || {}));
    url.searchParams.set('useParamServer', '0');
    url.searchParams.set('ts', String(Date.now() + runId));
    console.log(url.toString());
  }
}
