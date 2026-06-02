<template>
  <div id="cesiumContainer"></div>
  <button v-if="showPoseButton" id="poseButton" @click="printPose">Print Camera Pose</button>
  <div id="rq1Status">{{ statusText }}</div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import * as Cesium from 'cesium';
import axios from 'axios';
import {
  DEFAULT_PROTOCOL,
  applyCamera,
  buildTilesetOptions,
  cameraPose,
  createTilesetTracker,
  createViewer,
  getBoolean,
  getJson,
  getNumber,
  getQuery,
  makeResult,
  nextPostRender,
  waitStableFirstView,
} from '../lib/ttfvProtocol.js';

const statusText = ref('Measurement page ready.');
const showPoseButton = ref(false);
let viewerRef = null;

const DEFAULT_TILESET_URL = 'http://fzzt.fzjhdn.com:19005/model/t0tmk7d0N/tileset.json';
const DEFAULT_ION_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiJmYjYzNzliNy0wZDg3LTQwY2UtOTQzNi1hM2E2OWMyNGQzNzgiLCJpZCI6MTA2MTY3LCJpYXQiOjE2ODczMzg4MjV9.w9CwNSPueNXZhdnTzH7Reg2MYZ_-Dftfm4RobWqqyy4';

function printPose() {
  if (!viewerRef) return;
  const pose = cameraPose(viewerRef);
  console.log('CAMERA_POSE=' + JSON.stringify(pose, null, 2));
}

async function loadRuntimeParams(query) {
  const useParamServer = getBoolean(query, 'useParamServer', false);
  const inlineOptions = getJson(query, 'cesiumOptions', {});
  if (!useParamServer) return inlineOptions || {};

  try {
    const res = await axios.get('http://localhost:13521/api/data', { timeout: 5000 });
    console.log('PARAM_SERVER_RESULT=', res.data);
    return { ...(inlineOptions || {}), ...(res.data || {}) };
  } catch (error) {
    console.warn('Parameter server unavailable, using query/default Cesium options:', error.message || error);
    return inlineOptions || {};
  }
}

function summarizeTrace(trace, max = 400) {
  if (!Array.isArray(trace)) return [];
  if (trace.length <= max) return trace;
  return [...trace.slice(0, Math.floor(max / 2)), { type: 'trace_truncated', omitted: trace.length - max }, ...trace.slice(-Math.floor(max / 2))];
}

onMounted(async () => {
  const query = getQuery();
  const mode = query.get('mode') || 'framework'; // pose | adhoc | naive | all-only | framework | aop-framework
  const aopMode = mode === 'aop-framework' || mode === 'aop';
  const dataset = query.get('dataset') || 'default';
  const runId = getNumber(query, 'run_id', 1);
  const tilesetUrl = query.get('tilesetUrl') || query.get('url') || DEFAULT_TILESET_URL;
  const cameraMode = query.get('cameraMode') || 'fixed';
  const gettype = query.get('type') || 'load';
  const playwrightMode = getBoolean(query, 'playwright', false);
  const legacyPost = getBoolean(query, 'legacyPost', false) || (!playwrightMode && Boolean(query.get('clientSocket')));
  const clientSocket = query.get('clientSocket') || '';
  const gettypeurl = window.location.href.split('&')[0];
  const protocol = {
    cameraStableFrames: getNumber(query, 'cameraStableFrames', DEFAULT_PROTOCOL.cameraStableFrames),
    tileStableFrames: getNumber(query, 'tileStableFrames', DEFAULT_PROTOCOL.tileStableFrames),
    frameGuardMs: getNumber(query, 'frameGuardMs', DEFAULT_PROTOCOL.frameGuardMs),
    timeoutMs: getNumber(query, 'timeoutMs', DEFAULT_PROTOCOL.timeoutMs),
  };

  let finished = false;
  let timer = null;
  let t0 = null;
  window.__RESULT__ = null;

  function finish(result) {
    if (finished) return;
    finished = true;
    if (timer) clearTimeout(timer);

    window.__RESULT__ = result;
    console.log('TTFV_RESULT=' + JSON.stringify(result));
    console.log('RQ1_RESULT=' + JSON.stringify(result));
    statusText.value = `${result.approach} ${result.status}: ${result.ttfv_s ?? result.invalid_reason}`;

    if (legacyPost) {
      const value = result.status === 'valid' ? result.ttfv_s : protocol.timeoutMs / 1000;
      axios.post(`http://localhost:8085/cesium/sendBO?message=${gettypeurl}+${value}+${clientSocket}`)
        .then(res => {
          if (res.data.status !== 200) window.alert('Failed to send rendering time!');
          window.location.href = 'about:blank';
          window.close();
        })
        .catch(error => console.error('legacy post failed:', error.message || error));
    }
  }

  try {
    statusText.value = `Ready to initialize ${dataset} (${mode})...`;
    Cesium.Ion.defaultAccessToken = query.get('ionToken') || DEFAULT_ION_TOKEN || Cesium.Ion.defaultAccessToken;

    if (gettype !== 'load' && mode !== 'pose') {
      finish(makeResult({ dataset, approach: mode, runId, status: 'invalid', invalidReason: 'type_is_not_load' }));
      return;
    }

    timer = setTimeout(() => {
      finish(makeResult({ dataset, approach: mode, runId, status: 'invalid', invalidReason: 'timeout', t0 }));
    }, protocol.timeoutMs + 5000);

    const runtimeParams = await loadRuntimeParams(query);
    const tilesetOptions = buildTilesetOptions(runtimeParams);

    if (aopMode) {
      window.Cesium = Cesium;
      t0 = window.__AOP_TTFV__?.markStart?.('controlled_scene_initialization') ?? performance.now();
    } else {
      t0 = performance.now();
    }
    statusText.value = `Initializing Cesium scene for ${dataset}...`;

    const viewer = createViewer('cesiumContainer');
    viewerRef = viewer;
    window.__viewer = viewer;
    window.printCameraPose = () => {
      const pose = cameraPose(viewer);
      console.log('CAMERA_POSE=' + JSON.stringify(pose, null, 2));
      return pose;
    };

    const tileset = await Cesium.Cesium3DTileset.fromUrl(tilesetUrl, tilesetOptions);
    window.__tileset = tileset;
    const tracker = aopMode ? null : createTilesetTracker(tileset);
    viewer.scene.primitives.add(tileset);

    const cameraSource = await applyCamera(viewer, tileset, { dataset, cameraMode, runId });
    if (tracker) tracker.state.cameraApplied = true;
    window.__camera_source = cameraSource;

    if (aopMode) {
      statusText.value = `AOP probe is measuring stable TTFV for ${dataset}...`;
      clearTimeout(timer);
      return;
    }

    if (mode === 'pose') {
      showPoseButton.value = true;
      statusText.value = 'Adjust camera, then click Print Camera Pose.';
      clearTimeout(timer);
      return;
    }

    if (mode === 'adhoc' || mode === 'naive' || mode === 'all-only') {
      const waitStart = performance.now();
      while (!tracker.state.allTilesLoadedSeen && performance.now() - waitStart < protocol.timeoutMs) {
        await nextPostRender(viewer.scene);
      }
      if (!tracker.state.allTilesLoadedSeen) {
        finish(makeResult({
          dataset,
          approach: mode === 'all-only' ? 'all-only' : mode,
          runId,
          status: 'invalid',
          invalidReason: 'allTilesLoaded_timeout',
          t0,
          extra: { camera_source: cameraSource, protocol, tileset_options: tilesetOptions },
        }));
        return;
      }
      const tAll = tracker.state.tAll;
      console.log('Rendering time: ' + ((tAll - t0) / 1000) + ' s');
      finish(makeResult({
        dataset,
        approach: mode === 'all-only' ? 'all-only' : mode,
        runId,
        status: 'valid',
        t0,
        tAll,
        extra: {
          camera_source: cameraSource,
          protocol,
          tileset_options: tilesetOptions,
          event_trace: summarizeTrace(tracker.trace),
          load_progress_event: tracker.state.loadProgressEventName,
        },
      }));
      return;
    }

    const stable = await waitStableFirstView(viewer, tracker, protocol);
    const tAll = tracker.state.tAll;
    console.log('Rendering time: ' + ((stable.tStable - t0) / 1000) + ' s');
    finish(makeResult({
      dataset,
      approach: 'framework',
      runId,
      status: 'valid',
      t0,
      tAll,
      tStable: stable.tStable,
      extra: {
        camera_source: cameraSource,
        camera_mode: cameraMode,
        protocol,
        tileset_options: tilesetOptions,
        event_trace: summarizeTrace(tracker.trace),
        frame_trace: summarizeTrace(stable.frameTrace),
        load_progress_event: tracker.state.loadProgressEventName,
      },
    }));
  } catch (error) {
    finish(makeResult({
      dataset,
      approach: mode,
      runId,
      status: 'invalid',
      invalidReason: error.message === 'stable_first_view_timeout' ? 'stable_first_view_timeout' : 'initialization_error',
      error,
      t0,
      extra: error.frameTrace ? { frame_trace: summarizeTrace(error.frameTrace) } : {},
    }));
  }
});
</script>

<style>
#cesiumContainer {
  width: 100%;
  height: 100%;
  overflow: hidden;
}

#rq1Status {
  position: absolute;
  left: 12px;
  bottom: 12px;
  z-index: 10;
  max-width: calc(100vw - 24px);
  padding: 6px 10px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.65);
  color: white;
  font-size: 12px;
  font-family: monospace;
  pointer-events: none;
}

#poseButton {
  position: absolute;
  left: 12px;
  top: 12px;
  z-index: 10;
  padding: 8px 12px;
}
</style>
