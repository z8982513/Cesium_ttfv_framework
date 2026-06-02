const fs = require('fs');
const path = require('path');

function argValue(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  return fallback;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function safeCell(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\|/g, '\\|');
}

function fmt(value, digits = 3) {
  if (value === null || value === undefined || Number.isNaN(value)) return '';
  return Number(value).toFixed(digits);
}

function readJsonl(filePath) {
  return fs.readFileSync(filePath, 'utf-8')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => JSON.parse(line));
}

function groupBy(rows, keyFn) {
  const map = new Map();
  for (const row of rows) {
    const key = keyFn(row);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
}

function mean(values) {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function std(values) {
  if (values.length < 2) return 0;
  const m = mean(values);
  const variance = values.reduce((a, b) => a + (b - m) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function validRows(rows) {
  return rows.filter(row => row.status === 'valid' && Number.isFinite(Number(row.ttfv_s)));
}

function statsFor(rows, endpoint = 'ttfv_s') {
  const valid = rows.filter(row => row.status === 'valid' && Number.isFinite(Number(row[endpoint])));
  const values = valid.map(row => Number(row[endpoint]));
  const m = mean(values);
  const s = std(values);
  return {
    total: rows.length,
    valid: valid.length,
    invalid: rows.length - valid.length,
    invalidRatio: rows.length ? (rows.length - valid.length) / rows.length : null,
    mean: m,
    std: s,
    cv: m ? (s / m) * 100 : null,
  };
}

function makeStatsTable(rows) {
  const groups = groupBy(rows, row => [row.experiment || '', row.dataset || '', row.approach || '', row.configuration || '', row.setting || ''].join('\u0001'));
  const out = [];
  for (const [key, items] of groups) {
    const [experiment, dataset, approach, configuration, setting] = key.split('\u0001');
    const st = statsFor(items, 'ttfv_s');
    out.push({ experiment, dataset, approach, configuration, setting, ...st });
  }
  out.sort((a, b) => `${a.experiment}${a.dataset}${a.approach}${a.configuration}`.localeCompare(`${b.experiment}${b.dataset}${b.approach}${b.configuration}`));
  return out;
}

function makeEndpointGapTable(rows) {
  const valid = rows.filter(row => row.status === 'valid');
  const groups = groupBy(valid, row => [row.experiment || '', row.dataset || '', row.configuration || '', row.setting || ''].join('\u0001'));
  const out = [];
  for (const [key, items] of groups) {
    const eventRows = items.filter(row => row.approach === 'naive' || row.approach === 'all-only' || row.approach === 'adhoc');
    const stableRows = items.filter(row => row.approach === 'framework' || row.approach === 'aop-framework');
    const eventValues = eventRows.map(row => Number(row.ttfv_s)).filter(Number.isFinite);
    const stableValues = stableRows.map(row => Number(row.ttfv_stable_s ?? row.ttfv_s)).filter(Number.isFinite);
    const directLoadValues = stableRows.map(row => Number(row.ttfv_load_s)).filter(Number.isFinite);
    const directGapValues = stableRows.map(row => Number(row.endpoint_gap_s)).filter(Number.isFinite);
    const [experiment, dataset, configuration, setting] = key.split('\u0001');
    const eventMean = mean(eventValues.length ? eventValues : directLoadValues);
    const stableMean = mean(stableValues);
    const gapMean = directGapValues.length ? mean(directGapValues) : (eventMean !== null && stableMean !== null ? stableMean - eventMean : null);
    out.push({
      experiment,
      dataset,
      configuration,
      setting,
      eventMean,
      stableMean,
      gapMean,
      gapPercent: eventMean ? (gapMean / eventMean) * 100 : null,
      n: Math.min(eventValues.length || directLoadValues.length, stableValues.length),
    });
  }
  return out.filter(row => row.eventMean !== null || row.stableMean !== null);
}

function markdownStatsTable(rows) {
  const lines = [
    '| Experiment | Dataset | Approach | Configuration | Setting | N | Invalid | Mean (s) | Std. (s) | CV (%) |',
    '|---|---|---|---|---|---:|---:|---:|---:|---:|',
  ];
  for (const row of rows) {
    lines.push(`| ${safeCell(row.experiment)} | ${safeCell(row.dataset)} | ${safeCell(row.approach)} | ${safeCell(row.configuration)} | ${safeCell(row.setting)} | ${row.valid}/${row.total} | ${fmt(row.invalidRatio * 100, 2)}% | ${fmt(row.mean, 3)} | ${fmt(row.std, 4)} | ${fmt(row.cv, 2)} |`);
  }
  return lines.join('\n');
}

function markdownEndpointTable(rows) {
  const lines = [
    '| Experiment | Dataset | Configuration | Setting | Event endpoint (s) | AOP-stable endpoint (s) | Gap (s) | Gap (%) | N |',
    '|---|---|---|---|---:|---:|---:|---:|---:|',
  ];
  for (const row of rows) {
    lines.push(`| ${safeCell(row.experiment)} | ${safeCell(row.dataset)} | ${safeCell(row.configuration)} | ${safeCell(row.setting)} | ${fmt(row.eventMean, 3)} | ${fmt(row.stableMean, 3)} | ${fmt(row.gapMean, 3)} | ${fmt(row.gapPercent, 2)} | ${row.n} |`);
  }
  return lines.join('\n');
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function writeCsv(filePath, rows, columns) {
  const lines = [columns.join(',')];
  for (const row of rows) {
    lines.push(columns.map(col => csvEscape(row[col])).join(','));
  }
  fs.writeFileSync(filePath, lines.join('\n'), 'utf-8');
}

const input = path.resolve(argValue('input', path.join('results', 'rq1_results.jsonl')));
const outDir = path.resolve(argValue('outDir', 'results'));
ensureDir(outDir);
const rows = readJsonl(input);
const stats = makeStatsTable(rows);
const gaps = makeEndpointGapTable(rows);

const report = [
  '# TTFV Measurement Report',
  '',
  `Input: ${input}`,
  `Generated: ${new Date().toISOString()}`,
  '',
  '## Repeatability and validity',
  '',
  markdownStatsTable(stats),
  '',
  '## Event endpoint versus AOP-stable endpoint',
  '',
  markdownEndpointTable(gaps),
  '',
  'Notes: invalid runs are excluded from mean/std/CV. Statistical outliers are retained unless the run has an execution or screenshot failure. In AOP mode, the native event endpoint is used only as a comparative baseline and is not used to determine the framework endpoint.',
].join('\n');

const mdPath = path.join(outDir, 'ttfv_report.md');
const statsCsv = path.join(outDir, 'ttfv_stats.csv');
const gapsCsv = path.join(outDir, 'ttfv_endpoint_gaps.csv');
fs.writeFileSync(mdPath, report, 'utf-8');
writeCsv(statsCsv, stats, ['experiment', 'dataset', 'approach', 'configuration', 'setting', 'total', 'valid', 'invalid', 'invalidRatio', 'mean', 'std', 'cv']);
writeCsv(gapsCsv, gaps, ['experiment', 'dataset', 'configuration', 'setting', 'eventMean', 'stableMean', 'gapMean', 'gapPercent', 'n']);

console.log(report);
console.log(`\nSaved: ${mdPath}`);
console.log(`Saved: ${statsCsv}`);
console.log(`Saved: ${gapsCsv}`);
