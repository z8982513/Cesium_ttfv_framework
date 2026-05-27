import * as Cesium from 'cesium';

export const DEFAULT_PROTOCOL = Object.freeze({
  cameraStableFrames: 5,
  tileStableFrames: 5,
  frameGuardMs: 100,
  timeoutMs: 120000,
  maximumScreenSpaceError: 16,
});

export function nowIso() {
  return new Date().toISOString();
}

export function getQuery() {
  return new URL(window.location.href).searchParams;
}

export function getNumber(query, key, fallback) {
  const raw = query.get(key);
  if (raw === null || raw === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

export function getBoolean(query, key, fallback = false) {
  const raw = query.get(key);
  if (raw === null || raw === '') return fallback;
  if (raw === '1' || raw === 'true' || raw === 'yes') return true;
  if (raw === '0' || raw === 'false' || raw === 'no') return false;
  return fallback;
}

export function getJson(query, key, fallback = null) {
  const raw = query.get(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch (error) {
    console.warn(`Invalid JSON query parameter ${key}:`, error.message || error);
    return fallback;
  }
}

export function hasValue(obj, key) {
  return obj && Object.prototype.hasOwnProperty.call(obj, key) && obj[key] !== undefined && obj[key] !== null && obj[key] !== '';
}

function numberOption(obj, key, fallback = undefined) {
  if (!hasValue(obj, key)) return fallback;
  const value = Number(obj[key]);
  return Number.isFinite(value) ? value : fallback;
}

function boolOption(obj, key, fallback = undefined) {
  if (!hasValue(obj, key)) return fallback;
  const value = obj[key];
  if (value === true || value === 1 || value === '1' || value === 'true') return true;
  if (value === false || value === 0 || value === '0' || value === 'false') return false;
  return fallback;
}

export function buildTilesetOptions(params = {}) {
  const options = {};
  const numericKeys = [
    'maximumScreenSpaceError',
    'baseScreenSpaceError',
    'skipLevels',
    'skipScreenSpaceErrorFactor',
    'cullRequestsWhileMovingMultiplier',
    'cacheBytes',
    'maximumCacheOverflowBytes',
    'progressiveResolutionHeightFraction',
    'dynamicScreenSpaceErrorDensity',
    'dynamicScreenSpaceErrorFactor',
    'dynamicScreenSpaceErrorHeightFalloff',
    'foveatedConeSize',
    'foveatedMinimumScreenSpaceErrorRelaxation',
    'foveatedTimeDelay',
  ];
  const boolKeys = [
    'skipLevelOfDetail',
    'immediatelyLoadDesiredLevelOfDetail',
    'loadSiblings',
    'cullWithChildrenBounds',
    'cullRequestsWhileMoving',
    'preferLeaves',
    'dynamicScreenSpaceError',
    'foveatedScreenSpaceError',
    'preloadFlightDestinations',
  ];

  for (const key of numericKeys) {
    const value = numberOption(params, key);
    if (value !== undefined) options[key] = value;
  }
  for (const key of boolKeys) {
    const value = boolOption(params, key);
    if (value !== undefined) options[key] = value;
  }
  if (!hasValue(options, 'maximumScreenSpaceError')) {
    options.maximumScreenSpaceError = DEFAULT_PROTOCOL.maximumScreenSpaceError;
  }
  return options;
}

export function createViewer(containerId = 'cesiumContainer') {
  const viewer = new Cesium.Viewer(containerId, {
    animation: false,
    baseLayerPicker: false,
    fullscreenButton: false,
    geocoder: false,
    homeButton: false,
    infoBox: false,
    vrButton: false,
    sceneModePicker: false,
    selectionIndicator: false,
    timeline: false,
    navigationHelpButton: false,
    navigationInstructionsInitiallyVisible: false,
    imageryProvider: false,
    contextOptions: {
      webgl: {
        alpha: false,
        antialias: true,
        preserveDrawingBuffer: true,
        failIfMajorPerformanceCaveat: false,
      },
    },
  });

  viewer.cesiumWidget.creditContainer.style.display = 'none';
  viewer.scene.globe.baseColor = Cesium.Color.BLACK;
  return viewer;
}

export function nextPostRender(scene) {
  return new Promise(resolve => {
    function handler() {
      scene.postRender.removeEventListener(handler);
      resolve(performance.now());
    }
    scene.postRender.addEventListener(handler);
  });
}

export function cameraState(viewer) {
  const c = viewer.camera;
  return {
    x: c.positionWC.x,
    y: c.positionWC.y,
    z: c.positionWC.z,
    heading: c.heading,
    pitch: c.pitch,
    roll: c.roll,
  };
}

export function cameraChanged(previous, current, epsPos = 1e-3, epsAng = 1e-6) {
  if (!previous || !current) return true;
  const dp = Math.abs(previous.x - current.x) + Math.abs(previous.y - current.y) + Math.abs(previous.z - current.z);
  const da = Math.abs(previous.heading - current.heading) + Math.abs(previous.pitch - current.pitch) + Math.abs(previous.roll - current.roll);
  return dp > epsPos || da > epsAng;
}

export function cameraPose(viewer) {
  const c = viewer.camera;
  return {
    position: { x: c.positionWC.x, y: c.positionWC.y, z: c.positionWC.z },
    heading: c.heading,
    pitch: c.pitch,
    roll: c.roll,
    direction: { x: c.directionWC.x, y: c.directionWC.y, z: c.directionWC.z },
    up: { x: c.upWC.x, y: c.upWC.y, z: c.upWC.z },
  };
}

export async function loadCameraPose(dataset) {
  try {
    const res = await fetch('/camera_poses.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const poses = await res.json();
    return poses[dataset] || null;
  } catch {
    return null;
  }
}

function applyPose(viewer, pose, headingOffsetRad = 0) {
  viewer.camera.setView({
    destination: new Cesium.Cartesian3(pose.position.x, pose.position.y, pose.position.z),
    orientation: {
      heading: (pose.heading || 0) + headingOffsetRad,
      pitch: pose.pitch,
      roll: pose.roll || 0,
    },
  });
}

export async function applyCamera(viewer, tileset, { dataset, cameraMode = 'fixed', runId = 1 }) {
  const pose = await loadCameraPose(dataset);
  const variedOffset = cameraMode === 'varied' ? Cesium.Math.toRadians(((runId % 5) - 2) * 2.0) : 0;

  if (pose && pose.position) {
    applyPose(viewer, pose, variedOffset);
    return cameraMode === 'varied' ? 'camera_poses.json+heading_offset' : 'camera_poses.json';
  }

  await viewer.zoomTo(tileset);
  if (cameraMode === 'varied') {
    viewer.camera.rotateRight(variedOffset);
    return 'zoomTo+heading_offset';
  }
  return 'zoomTo';
}

function eventName(event) {
  if (event === null || event === undefined) return null;
  return typeof event.addEventListener === 'function' ? 'event' : typeof event === 'function' ? 'function' : typeof event;
}

export function createTilesetTracker(tileset) {
  const trace = [];
  const state = {
    allTilesLoadedSeen: false,
    cameraApplied: false,
    tAll: null,
    latestLoadProgress: { pendingRequests: Number.POSITIVE_INFINITY, processingTiles: Number.POSITIVE_INFINITY },
    loadProgressEventName: null,
  };

  tileset.allTilesLoaded.addEventListener(() => {
    const t = performance.now();
    if (!state.cameraApplied) {
      trace.push({ type: 'allTilesLoaded_ignored_before_camera', t });
      return;
    }
    if (!state.allTilesLoadedSeen) state.tAll = t;
    state.allTilesLoadedSeen = true;
    trace.push({ type: 'allTilesLoaded', t });
  });

  const loadProgressEvent = tileset.loadProgress || tileset.tileLoadProgressEvent;
  state.loadProgressEventName = tileset.loadProgress ? 'loadProgress' : tileset.tileLoadProgressEvent ? 'tileLoadProgressEvent' : eventName(loadProgressEvent);
  if (loadProgressEvent && typeof loadProgressEvent.addEventListener === 'function') {
    loadProgressEvent.addEventListener((pendingRequests, processingTiles) => {
      const pending = Number(pendingRequests);
      const processing = Number(processingTiles);
      state.latestLoadProgress = {
        pendingRequests: Number.isFinite(pending) ? pending : 0,
        processingTiles: Number.isFinite(processing) ? processing : 0,
      };
      trace.push({ type: state.loadProgressEventName || 'loadProgress', t: performance.now(), pendingRequests, processingTiles });
    });
  }

  return {
    state,
    trace,
    get pendingRequests() {
      if (Number.isFinite(state.latestLoadProgress.pendingRequests)) return state.latestLoadProgress.pendingRequests;
      return tileset.tilesLoaded ? 0 : Number.POSITIVE_INFINITY;
    },
    get processingTiles() {
      if (Number.isFinite(state.latestLoadProgress.processingTiles)) return state.latestLoadProgress.processingTiles;
      return tileset.tilesLoaded ? 0 : Number.POSITIVE_INFINITY;
    },
  };
}

export async function waitStableFirstView(viewer, tracker, protocol = DEFAULT_PROTOCOL) {
  const cameraStableFrames = protocol.cameraStableFrames ?? DEFAULT_PROTOCOL.cameraStableFrames;
  const tileStableFrames = protocol.tileStableFrames ?? DEFAULT_PROTOCOL.tileStableFrames;
  const frameGuardMs = protocol.frameGuardMs ?? DEFAULT_PROTOCOL.frameGuardMs;
  const timeoutMs = protocol.timeoutMs ?? DEFAULT_PROTOCOL.timeoutMs;

  const waitStart = performance.now();
  let previousCamera = cameraState(viewer);
  let previousFrameTime = null;
  let cameraStableCount = 0;
  let stableTileFrames = 0;
  const frameTrace = [];

  while (performance.now() - waitStart < timeoutMs) {
    const frameTime = await nextPostRender(viewer.scene);
    const currentCamera = cameraState(viewer);
    const frameIntervalMs = previousFrameTime === null ? 0 : frameTime - previousFrameTime;
    previousFrameTime = frameTime;

    if (!cameraChanged(previousCamera, currentCamera)) cameraStableCount += 1;
    else cameraStableCount = 0;
    previousCamera = currentCamera;

    const pendingRequests = tracker.pendingRequests;
    const processingTiles = tracker.processingTiles;
    const frameReady = frameIntervalMs <= frameGuardMs;
    const cameraReady = cameraStableCount >= cameraStableFrames;
    const loadingReady = tracker.state.allTilesLoadedSeen && pendingRequests === 0 && processingTiles === 0;
    const stableFrame = cameraReady && loadingReady && frameReady;

    if (stableFrame) stableTileFrames += 1;
    else stableTileFrames = 0;

    if (frameTrace.length < 2000) {
      frameTrace.push({
        t: frameTime,
        frameIntervalMs,
        cameraStableCount,
        stableTileFrames,
        pendingRequests,
        processingTiles,
        frameReady,
        cameraReady,
        loadingReady,
      });
    }

    if (stableTileFrames >= tileStableFrames) {
      return {
        tStable: frameTime,
        frameTrace,
        cameraStableFrames,
        tileStableFrames,
        frameGuardMs,
      };
    }
  }

  const error = new Error('stable_first_view_timeout');
  error.frameTrace = frameTrace;
  throw error;
}

export function makeResult({ dataset, approach, runId, status, invalidReason = null, error = null, t0 = null, tAll = null, tStable = null, extra = {} }) {
  const valid = status === 'valid' && typeof t0 === 'number' && (typeof tStable === 'number' || typeof tAll === 'number');
  const endpoint = typeof tStable === 'number' ? tStable : tAll;
  return {
    dataset,
    approach,
    run_id: runId,
    status,
    invalid_reason: invalidReason,
    error_message: error ? String(error.message || error) : null,
    t0,
    t_all: tAll,
    t_stable: tStable,
    ttfv_load_ms: valid && typeof tAll === 'number' ? tAll - t0 : null,
    ttfv_load_s: valid && typeof tAll === 'number' ? (tAll - t0) / 1000 : null,
    ttfv_stable_ms: valid && typeof tStable === 'number' ? tStable - t0 : null,
    ttfv_stable_s: valid && typeof tStable === 'number' ? (tStable - t0) / 1000 : null,
    ttfv_ms: valid ? endpoint - t0 : null,
    ttfv_s: valid ? (endpoint - t0) / 1000 : null,
    endpoint_gap_ms: valid && typeof tAll === 'number' && typeof tStable === 'number' ? tStable - tAll : null,
    endpoint_gap_s: valid && typeof tAll === 'number' && typeof tStable === 'number' ? (tStable - tAll) / 1000 : null,
    timestamp: nowIso(),
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    user_agent: navigator.userAgent,
    cesium_version: Cesium.VERSION,
    ...extra,
  };
}
