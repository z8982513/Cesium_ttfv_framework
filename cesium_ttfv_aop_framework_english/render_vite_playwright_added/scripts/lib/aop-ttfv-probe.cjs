function buildAopTtfvProbeScript(config = {}) {
  const cfg = {
    cameraStableFrames: Number(config.cameraStableFrames ?? 5),
    tileStableFrames: Number(config.tileStableFrames ?? 5),
    frameGuardMs: Number(config.frameGuardMs ?? 100),
    timeoutMs: Number(config.timeoutMs ?? 120000),
  };

  return `
(() => {
  const config = ${JSON.stringify(cfg)};
  const state = {
    t0: performance.now(),
    t0Source: 'probe_install',
    tStable: null,
    result: null,
    scenes: new WeakSet(),
    tilesetSet: new WeakSet(),
    tilesets: [],
    stats: new WeakMap(),
    lastFrameAt: null,
    lastCameraSignature: null,
    cameraStableCount: 0,
    tileStableCount: 0,
    acceptedFrames: 0,
    visibleTileFrames: 0,
    trace: [],
    patchedCesiumObjects: new WeakSet(),
  };

  function pushTrace(item) {
    if (state.trace.length < 2000) state.trace.push({ t: performance.now(), ...item });
  }

  function finiteNumber(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '0';
    return value.toFixed(6);
  }

  function vectorSignature(value) {
    if (!value) return '0,0,0';
    return [finiteNumber(value.x), finiteNumber(value.y), finiteNumber(value.z)].join(',');
  }

  function cameraSignature(camera) {
    if (!camera) return '';
    const frustum = camera.frustum || {};
    return [
      vectorSignature(camera.positionWC || camera.position),
      vectorSignature(camera.directionWC || camera.direction),
      vectorSignature(camera.upWC || camera.up),
      vectorSignature(camera.rightWC || camera.right),
      finiteNumber(camera.heading),
      finiteNumber(camera.pitch),
      finiteNumber(camera.roll),
      finiteNumber(frustum.fov),
      finiteNumber(frustum.aspectRatio),
      finiteNumber(frustum.near),
      finiteNumber(frustum.far),
    ].join('|');
  }

  function looksLikeTileset(value) {
    return Boolean(value && typeof value === 'object' && 'tilesLoaded' in value && value.tileVisible && typeof value.tileVisible.addEventListener === 'function');
  }

  function registerTileset(tileset, source) {
    if (!looksLikeTileset(tileset) || state.tilesetSet.has(tileset)) return;
    state.tilesetSet.add(tileset);
    state.tilesets.push(tileset);
    const stat = { visibleThisFrame: 0, everVisible: false, lastTilesLoaded: false, source: source || 'unknown' };
    state.stats.set(tileset, stat);
    try {
      tileset.tileVisible.addEventListener(() => {
        stat.visibleThisFrame += 1;
        stat.everVisible = true;
      });
    } catch (e) {}
    pushTrace({ type: 'tileset_registered', source: stat.source, tilesetCount: state.tilesets.length });
  }

  function registerScene(scene, source) {
    if (!scene || state.scenes.has(scene)) return;
    state.scenes.add(scene);
    try {
      if (scene.postRender && typeof scene.postRender.addEventListener === 'function') {
        scene.postRender.addEventListener(() => onPostRender(scene));
      }
    } catch (e) {}
    pushTrace({ type: 'scene_registered', source: source || 'unknown' });
  }

  function clearVisibleCounters() {
    for (const tileset of state.tilesets) {
      const stat = state.stats.get(tileset);
      if (stat) stat.visibleThisFrame = 0;
    }
  }

  function aggregateTilesetState() {
    let visibleThisFrame = false;
    let everVisible = false;
    let ready = state.tilesets.length > 0;
    let activeTilesets = 0;

    for (const tileset of state.tilesets) {
      if (!tileset || tileset.show === false) continue;
      activeTilesets += 1;
      const stat = state.stats.get(tileset);
      const tilesLoaded = tileset.tilesLoaded === true;
      if (stat) stat.lastTilesLoaded = tilesLoaded;
      if (!tilesLoaded) ready = false;
      if (stat && stat.visibleThisFrame > 0) visibleThisFrame = true;
      if (stat && stat.everVisible) everVisible = true;
    }

    if (activeTilesets === 0) ready = false;
    return { ready, visibleThisFrame, everVisible, activeTilesets };
  }

  function finish(now) {
    if (state.result !== null) return;
    state.tStable = now;
    state.result = {
      t0: state.t0,
      t0_source: state.t0Source,
      t_stable: now,
      tStable: now,
      ttfv_ms: now - state.t0,
      ttfv_s: (now - state.t0) / 1000,
      ttfv_stable_ms: now - state.t0,
      ttfv_stable_s: (now - state.t0) / 1000,
      ttfv_endpoint: 'aop_stable',
      cameraStableFrames: config.cameraStableFrames,
      tileStableFrames: config.tileStableFrames,
      frameGuardMs: config.frameGuardMs,
      tilesetCount: state.tilesets.length,
      acceptedFrames: state.acceptedFrames,
      visibleTileFrames: state.visibleTileFrames,
      source: 'aop_post_render_runtime_state',
      trace: state.trace,
    };
    pushTrace({ type: 'aop_stable_endpoint', tStable: now, ttfv_s: state.result.ttfv_s });
  }

  function onPostRender(scene) {
    if (state.result !== null) return;
    const now = performance.now();
    const interval = state.lastFrameAt === null ? 0 : now - state.lastFrameAt;
    state.lastFrameAt = now;

    const frameReady = interval <= config.frameGuardMs;
    if (!frameReady) {
      state.cameraStableCount = 0;
      state.tileStableCount = 0;
      state.lastCameraSignature = cameraSignature(scene.camera);
      clearVisibleCounters();
      pushTrace({ type: 'frame_rejected', interval });
      return;
    }

    state.acceptedFrames += 1;
    const currentCamera = cameraSignature(scene.camera);
    if (currentCamera === state.lastCameraSignature) state.cameraStableCount += 1;
    else {
      state.cameraStableCount = 1;
      state.lastCameraSignature = currentCamera;
    }

    const tileState = aggregateTilesetState();
    if (tileState.visibleThisFrame) state.visibleTileFrames += 1;

    const cameraReady = state.cameraStableCount >= config.cameraStableFrames;
    const tileReady = tileState.ready && tileState.everVisible;
    if (tileReady) state.tileStableCount += 1;
    else state.tileStableCount = 0;

    if (state.trace.length < 2000) {
      state.trace.push({
        t: now,
        type: 'post_render_sample',
        interval,
        frameReady,
        cameraStableCount: state.cameraStableCount,
        tileStableCount: state.tileStableCount,
        cameraReady,
        tileReady,
        tilesetCount: state.tilesets.length,
        activeTilesets: tileState.activeTilesets,
        visibleThisFrame: tileState.visibleThisFrame,
        everVisible: tileState.everVisible,
      });
    }

    if (cameraReady && state.tileStableCount >= config.tileStableFrames) finish(now);
    clearVisibleCounters();
  }

  function patchCesium(Cesium) {
    if (!Cesium || state.patchedCesiumObjects.has(Cesium)) return;
    state.patchedCesiumObjects.add(Cesium);

    try {
      const Scene = Cesium.Scene;
      if (Scene && Scene.prototype && Scene.prototype.render && !Scene.prototype.render.__aopTtfvPatched) {
        const originalRender = Scene.prototype.render;
        Scene.prototype.render = function() {
          registerScene(this, 'Scene.render');
          return originalRender.apply(this, arguments);
        };
        Scene.prototype.render.__aopTtfvPatched = true;
      }
    } catch (e) {}

    try {
      const PrimitiveCollection = Cesium.PrimitiveCollection;
      if (PrimitiveCollection && PrimitiveCollection.prototype && PrimitiveCollection.prototype.add && !PrimitiveCollection.prototype.add.__aopTtfvPatched) {
        const originalAdd = PrimitiveCollection.prototype.add;
        PrimitiveCollection.prototype.add = function(primitive) {
          registerTileset(primitive, 'PrimitiveCollection.add');
          return originalAdd.apply(this, arguments);
        };
        PrimitiveCollection.prototype.add.__aopTtfvPatched = true;
      }
    } catch (e) {}

    try {
      const Tileset = Cesium.Cesium3DTileset;
      if (Tileset && Tileset.prototype && Tileset.prototype.update && !Tileset.prototype.update.__aopTtfvPatched) {
        const originalUpdate = Tileset.prototype.update;
        Tileset.prototype.update = function() {
          registerTileset(this, 'Cesium3DTileset.update');
          return originalUpdate.apply(this, arguments);
        };
        Tileset.prototype.update.__aopTtfvPatched = true;
      }
      if (Tileset && typeof Tileset.fromUrl === 'function' && !Tileset.fromUrl.__aopTtfvPatched) {
        const originalFromUrl = Tileset.fromUrl;
        Tileset.fromUrl = async function() {
          const tileset = await originalFromUrl.apply(this, arguments);
          registerTileset(tileset, 'Cesium3DTileset.fromUrl');
          return tileset;
        };
        Tileset.fromUrl.__aopTtfvPatched = true;
      }
    } catch (e) {}

    pushTrace({ type: 'cesium_patched' });
  }

  const api = {
    get result() {
      return state.result;
    },
    get state() {
      return {
        t0: state.t0,
        t0_source: state.t0Source,
        tStable: state.tStable,
        cameraStableCount: state.cameraStableCount,
        tileStableCount: state.tileStableCount,
        tilesetCount: state.tilesets.length,
        visibleTileFrames: state.visibleTileFrames,
      };
    },
    markStart(source) {
      if (state.result !== null) return state.t0;
      state.t0 = performance.now();
      state.t0Source = source || 'markStart';
      state.tStable = null;
      state.lastFrameAt = null;
      state.lastCameraSignature = null;
      state.cameraStableCount = 0;
      state.tileStableCount = 0;
      state.acceptedFrames = 0;
      state.visibleTileFrames = 0;
      state.trace = [];
      pushTrace({ type: 'mark_start', source: state.t0Source });
      return state.t0;
    },
    registerScene,
    registerTileset,
    patchCesium,
  };

  try {
    Object.defineProperty(window, '__AOP_TTFV__', { value: api, configurable: true });
  } catch (e) {
    window.__AOP_TTFV__ = api;
  }

  let cesiumValue = window.Cesium;
  try {
    Object.defineProperty(window, 'Cesium', {
      configurable: true,
      get() { return cesiumValue; },
      set(value) {
        cesiumValue = value;
        patchCesium(value);
      },
    });
  } catch (e) {}

  if (cesiumValue) patchCesium(cesiumValue);

  const timer = setInterval(() => {
    if (window.Cesium) patchCesium(window.Cesium);
    if (state.result !== null) clearInterval(timer);
  }, 50);
})();
`;
}

module.exports = { buildAopTtfvProbeScript };
