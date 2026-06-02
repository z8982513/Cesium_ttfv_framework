<template>
  <div id="cesiumContainer">
  </div>
</template>
<script setup>
import {onMounted} from "vue";
import * as Cesium from 'cesium';
import axios from "axios";
import {HeadingPitchRange} from "cesium";

import { Cartesian3 } from "@cesium/engine";
import { Cartographic } from "@cesium/engine";
import { Math } from "@cesium/engine";

onMounted(() => {

  let params = {}
  let startTime;
  let endTime;
  let zoomoutTime;
  let zoominTime;
  let roateTime;
  let type;
  let isEnd = false;
  const currentURL = window.location.href;


  let getqyinfo = currentURL.split('?')[1]
  let getqys = new URLSearchParams('?' + getqyinfo)
  let gettype = getqys.get('type')
  let getclientSocket = getqys.get('clientSocket')
  let gettypeurl = currentURL.split('&')[0]

  Cesium.Ion.defaultAccessToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiJmYjYzNzliNy0wZDg3LTQwY2UtOTQzNi1hM2E2OWMyNGQzNzgiLCJpZCI6MTA2MTY3LCJpYXQiOjE2ODczMzg4MjV9.w9CwNSPueNXZhdnTzH7Reg2MYZ_-Dftfm4RobWqqyy4"
  let viewer = new Cesium.Viewer("cesiumContainer", {
    animation: false, // Animation widget
    baseLayerPicker: false, // Layer picker for base layers
    fullscreenButton: false, // Fullscreen button
    geocoder: false, // Geocoder and search button
    homeButton: false, // Home button for returning to the default camera view
    infoBox: false, //Info box for feature details
    vrButton: false, //VR mode button for switching between flat and panoramic views
    sceneModePicker: false, // Scene mode picker for switching among 2D, 3D, and Columbus View
    selectionIndicator: false, // Selection indicator for the currently selected feature
    timeline: false, // Timeline widget
    navigationHelpButton: false, // Navigation help button
    navigationInstructionsInitiallyVisible: false, // Whether navigation instructions are initially visible
    imageryProvider: false,
    contextOptions: {
      webgl: {
        alpha: true,
        depth: false,
        stencil: true,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true,
        failIfMajorPerformanceCaveat: false,
      },
      allowTextureFilterAnisotropic: true,
      requestWebgl1: true,
    }
  })
  viewer.cesiumWidget.creditContainer.style.display = 'none'
  viewer.scene.globe.baseColor = Cesium.Color.BLACK;//Set the globe color

  getParameters()

  // render()

  async function render() {

    const tileset = await Cesium.Cesium3DTileset.fromUrl(
        // Large case
        // "http://fzzt.fzjhdn.com:19005/model/OiiEgtLO/tileset.json",
          // "http://localhost:8003/tileset.json",
          // "file:///E:/shujuji/tileset.json",
      //  " http://data.mars3d.cn/3dtiles/qx-dyt/tileset.json",
        // Small case
        "http://fzzt.fzjhdn.com:19005/model/t0tmk7d0N/tileset.json",
        // Medium case
        // "http://fzzt.fzjhdn.com:19005/model/zrZ6KKuk/tileset.json",
        //Highway case
        // "http://fzzt.fzjhdn.com:19005/model/tspL4m5aZ/tileset.json",
        
        // Mine case
        //"http://fzzt.fzjhdn.com:19005/model/obl0OEgD/tileset.json",
        {
          // maximumScreenSpaceError: params.maximumScreenSpaceError,
          maximumScreenSpaceError: 16,
          skipLevelOfDetail: (params.skipLevelOfDetail == 0) ? false : true,
          baseScreenSpaceError: params.baseScreenSpaceError,
          skipLevels: params.skipLevels,
          skipScreenSpaceErrorFactor: params.skipScreenSpaceErrorFactor,
          immediatelyLoadDesiredLevelOfDetail: (params.immediatelyLoadDesiredLevelOfDetail == 0) ? false : true,
          loadSiblings: (params.loadSiblings == 0) ? false : true,
          cullWithChildrenBounds: (params.cullWithChildrenBounds == 0) ? false : true,
          cullRequestsWhileMoving: (params.cullRequestsWhileMoving == 0) ? false : true,
          cullRequestsWhileMovingMultiplier: params.cullRequestsWhileMovingMultiplier,
          preferLeaves: (params.preferLeaves == 0) ? false : true,
          cacheBytes: params.cacheBytes,
          maximumCacheOverflowBytes: params.maximumCacheOverflowBytes,
          progressiveResolutionHeightFraction: params.progressiveResolutionHeightFraction,
          dynamicScreenSpaceError: (params.dynamicScreenSpaceError == 0) ? false : true,
          dynamicScreenSpaceErrorDensity: params.dynamicScreenSpaceErrorDensity,
          dynamicScreenSpaceErrorFactor: params.dynamicScreenSpaceErrorFactor,
          dynamicScreenSpaceErrorHeightFalloff: params.dynamicScreenSpaceErrorHeightFalloff,
          foveatedScreenSpaceError: (params.foveatedScreenSpaceError == 0) ? false : true,
          foveatedConeSize: params.foveatedConeSize,
          foveatedMinimumScreenSpaceErrorRelaxation: params.foveatedMinimumScreenSpaceErrorRelaxation,
          foveatedTimeDelay: params.foveatedTimeDelay,
          preloadFlightDestinations: (params.preloadFlightDestinations == 0) ? false : true
          

          // maximumScreenSpaceError: params.maximumScreenSpaceError,
          // skipLevelOfDetail: (params.skipLevelOfDetail == 0) ? false : true,
          // baseScreenSpaceError: params.baseScreenSpaceError,
          // skipLevels: params.skipLevels,
          // skipScreenSpaceErrorFactor: params.skipScreenSpaceErrorFactor,
          // immediatelyLoadDesiredLevelOfDetail: (params.immediatelyLoadDesiredLevelOfDetail == 0) ? false : true,
          // loadSiblings: (params.loadSiblings == 0) ? false : true,
          // cullWithChildrenBounds: (params.cullWithChildrenBounds == 0) ? false : true,
          // cullRequestsWhileMoving: (params.cullRequestsWhileMoving == 0) ? false : true,
          // cullRequestsWhileMovingMultiplier: params.cullRequestsWhileMovingMultiplier,
          // preferLeaves: (params.preferLeaves == 0) ? false : true,
          // cacheBytes: params.cacheBytes,
          // maximumCacheOverflowBytes: params.maximumCacheOverflowBytes,
          // progressiveResolutionHeightFraction: params.progressiveResolutionHeightFraction,
          // dynamicScreenSpaceError: (params.dynamicScreenSpaceError == 0) ? false : true,
          // dynamicScreenSpaceErrorDensity: params.dynamicScreenSpaceErrorDensity,
          // dynamicScreenSpaceErrorFactor: params.dynamicScreenSpaceErrorFactor,
          // dynamicScreenSpaceErrorHeightFalloff: params.dynamicScreenSpaceErrorHeightFalloff,
          // foveatedScreenSpaceError: (params.foveatedScreenSpaceError == 0) ? false : true,
          // foveatedConeSize: params.foveatedConeSize,
          // foveatedMinimumScreenSpaceErrorRelaxation: params.foveatedMinimumScreenSpaceErrorRelaxation,
          // foveatedTimeDelay: params.foveatedTimeDelay,
          // preloadFlightDestinations: (params.preloadFlightDestinations == 0) ? false : true

        });


    if (gettype == 'load') {
      startTime = new Date().getTime()
      console.log("Loading tiles")
      viewer.scene.primitives.add(tileset);
      // let position = {
      //   x: -2783049.7447303026,
      //   y: 5007610.915964543,
      //   z: 2794075.6873596963,
      // };
      // let cartographic = Cartographic.fromCartesian(position); //The longitude and latitude returned here are in radians
      // let lon = Math.toDegrees(cartographic.longitude); //Convert radians to degrees. Small decimal inaccuracies may appear due to JavaScript precision, but the precision is sufficient here.
      // let lat = Math.toDegrees(cartographic.latitude);
      // viewer.camera.setView({
      //   destination: Cartesian3.fromDegrees(lon, lat, 1350),
      //   orientation: {
      //     heading: Math.toRadians(0.0),
      //     pitch: Math.toRadians(-90),
      //     roll: 0.0,
      //   },
      // });

      viewer.zoomTo(tileset
          // new HeadingPitchRange(
          //     0,
          //     -0.5,
          //     350
          // )
      );

      // Add to the scene

    // Set the camera view to ensure that the loaded model is visible
    // viewer.camera.setView({
    // destination: Cesium.Cartesian3.fromDegrees(108.959834, 34.216894, 591), // Use the specified longitude, latitude, and height
    // orientation: {
    //     heading: Cesium.Math.toRadians(4),   // Set the heading angle to 4 degrees
    //     pitch: Cesium.Math.toRadians(-37),  // Set the pitch angle to -37 degrees
    //     roll: 0.0  // Set the roll angle to 0 degrees
    // }
    //    });
    }

    tileset.allTilesLoaded.addEventListener(function () {

      //End time
      endTime = new Date().getTime()
      //Rendering time
      if (startTime) {
        var name = 'Rendering time'
        let rendertime = (endTime - startTime) / 1000
        console.log("Rendering time: " + rendertime + " s")

        // Get parameters required for MSSE
        // var screenHeight = viewer.canvas.clientHeight;
        //
        // var camera = viewer.scene.camera;
        // var cameraPosition = camera.position;
        // var tileCenter = tileset.boundingSphere.center;
        // var distance = Cesium.Cartesian3.distance(cameraPosition, tileCenter)
        //
        // var frustum = camera.frustum;
        // console.log(frustum)
        // var FOV = Cesium.Math.toDegrees(frustum.fov);
        // var aspectRatio = frustum.aspectRatio
        //
        // console.log('height:', screenHeight);
        // console.log('distance:', distance);
        // console.log('fov;', FOV);
        // console.log("aspectRatio:", aspectRatio)

        SendRenderTime(rendertime);
        startTime = null;
      }
    })
  }

  async function getParameters() {
    params = await axios.get("http://localhost:13521/api/data")
        .then(res => {
          console.log(res)
          return res.data
        })
    render()
  }

  function SendRenderTime(rendertime) {
    // test
    // axios.post(`http://localhost:8084/cesium/send?message=${gettypeurl}+${rendertime}+${getclientSocket}`)
    // optimistic
        axios.post(`http://localhost:8085/cesium/sendBO?message=${gettypeurl}+${rendertime}+${getclientSocket}`)
        .then(res => {
          if (res.data.status !== 200) {
            return window.alert('Failed to send rendering time!')
          }
          closePage();
        })
  }

  var timeId=setTimeout(function(){
    SendRenderTime(120000);
  },60000);

  function closePage() {
    if (navigator.userAgent.indexOf("Firefox") != -1 || navigator.userAgent.indexOf("Chrome") != -1) {
      window.location.href = "about:blank";
    } else {
      window.opener = null;
      window.open("", "_self");
    }
    window.close()
  }

  window.addEventListener("beforeunload",function(){
    console.log("111");
    this.clearTimeout(timeId);
  })
})


</script>
<style>
#cesiumContainer {
  width: 100%;
  height: 100%;
  overflow: hidden;
}
</style>






 <!-- <template>
  <div id="cesiumContainer">
  </div>
</template>
<script setup>
import {onMounted} from "vue";
import * as Cesium from 'cesium';
import axios from "axios";
import {HeadingPitchRange} from "cesium";
import { Cartesian3 } from "@cesium/engine";
import { Cartographic } from "@cesium/engine";
import { Math } from "@cesium/engine";


onMounted(() => {

  let params = {}
  let startTime;
  let endTime;
  let zoomoutTime;
  let zoominTime;
  let roateTime;
  let type;
  let isEnd = false;
  const currentURL = window.location.href;


  let getqyinfo = currentURL.split('?')[1]
  let getqys = new URLSearchParams('?' + getqyinfo)
  let gettype = getqys.get('type')
  let getclientSocket = getqys.get('clientSocket')
  let gettypeurl = currentURL.split('&')[0]

  Cesium.Ion.defaultAccessToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiJmYjYzNzliNy0wZDg3LTQwY2UtOTQzNi1hM2E2OWMyNGQzNzgiLCJpZCI6MTA2MTY3LCJpYXQiOjE2ODczMzg4MjV9.w9CwNSPueNXZhdnTzH7Reg2MYZ_-Dftfm4RobWqqyy4"
  let viewer = new Cesium.Viewer("cesiumContainer", {
    animation: false, // Animation widget
    baseLayerPicker: false, // Layer picker for base layers
    fullscreenButton: false, // Fullscreen button
    geocoder: false, // Geocoder and search button
    homeButton: false, // Home button for returning to the default camera view
    infoBox: false, //Info box for feature details
    vrButton: false, //VR mode button for switching between flat and panoramic views
    sceneModePicker: false, // Scene mode picker for switching among 2D, 3D, and Columbus View
    selectionIndicator: false, // Selection indicator for the currently selected feature
    timeline: false, // Timeline widget
    navigationHelpButton: false, // Navigation help button
    navigationInstructionsInitiallyVisible: false, // Whether navigation instructions are initially visible
    imageryProvider: false,
    contextOptions: {
      webgl: {
        alpha: true,
        depth: false,
        stencil: true,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true,
        failIfMajorPerformanceCaveat: false,
      },
      allowTextureFilterAnisotropic: true,
      requestWebgl1: true,
    }
  })
  viewer.cesiumWidget.creditContainer.style.display = 'none'
  viewer.scene.globe.baseColor = Cesium.Color.BLACK;//Set the globe color

  // getParameters()

  render()

  async function render() {

    const tileset = await Cesium.Cesium3DTileset.fromUrl(
        // Large case
        // "http://fzzt.fzjhdn.com:19005/model/OiiEgtLO/tileset.json",
        // "https://invest.zjw.ningbo.gov.cn/BIM/yzddgj/5/tileset.json",
        // Small case
        // "http://fzzt.fzjhdn.com:19005/model/t0tmk7d0N/tileset.json",
        // Medium case
        // "http://fzzt.fzjhdn.com:19005/model/zrZ6KKuk/tileset.json",
        // Highway case
        "http://fzzt.fzjhdn.com:19005/model/tspL4m5aZ/tileset.json",
        // "http://fzzt.fzjhdn.com:19005/model/tXTkNfnbV/tileset.json",
        // Mine case
        // "http://fzzt.fzjhdn.com:19005/model/obl0OEgD/tileset.json",
        {
          // maximumScreenSpaceError:16,
          maximumScreenSpaceError: params.maximumScreenSpaceError,
          skipLevelOfDetail: (params.skipLevelOfDetail == 0) ? false : true,
          baseScreenSpaceError: params.baseScreenSpaceError,
          skipLevels: params.skipLevels,
          skipScreenSpaceErrorFactor: params.skipScreenSpaceErrorFactor,
          immediatelyLoadDesiredLevelOfDetail: (params.immediatelyLoadDesiredLevelOfDetail == 0) ? false : true,
          loadSiblings: (params.loadSiblings == 0) ? false : true,
          cullWithChildrenBounds: (params.cullWithChildrenBounds == 0) ? false : true,
          cullRequestsWhileMoving: (params.cullRequestsWhileMoving == 0) ? false : true,
          cullRequestsWhileMovingMultiplier: params.cullRequestsWhileMovingMultiplier,
          preferLeaves: (params.preferLeaves == 0) ? false : true,
          cacheBytes: params.cacheBytes,
          maximumCacheOverflowBytes: params.maximumCacheOverflowBytes,
          progressiveResolutionHeightFraction: params.progressiveResolutionHeightFraction,
          dynamicScreenSpaceError: (params.dynamicScreenSpaceError == 0) ? false : true,
          dynamicScreenSpaceErrorDensity: params.dynamicScreenSpaceErrorDensity,
          dynamicScreenSpaceErrorFactor: params.dynamicScreenSpaceErrorFactor,
          dynamicScreenSpaceErrorHeightFalloff: params.dynamicScreenSpaceErrorHeightFalloff,
          foveatedScreenSpaceError: (params.foveatedScreenSpaceError == 0) ? false : true,
          foveatedConeSize: params.foveatedConeSize,
          foveatedMinimumScreenSpaceErrorRelaxation: params.foveatedMinimumScreenSpaceErrorRelaxation,
          foveatedTimeDelay: params.foveatedTimeDelay,
          preloadFlightDestinations: (params.preloadFlightDestinations == 0) ? false : true

          //HXR
          // skipLevelOfDetail:true,
          // skipLevels:4,
          // immediatelyLoadDesiredLevelOfDetail:true,
          // progressiveResolutionHeightFraction:0.0

        });


    if (gettype == 'load') {
      startTime = new Date().getTime()
      console.log("Loading tiles")
      viewer.scene.primitives.add(tileset);

      let position = {
        x: -2783049.7447303026,
        y: 5007610.915964543,
        z: 2794075.6873596963,
      };
      let cartographic = Cartographic.fromCartesian(position); //The longitude and latitude returned here are in radians
      let lon = Math.toDegrees(cartographic.longitude); //Convert radians to degrees. Small decimal inaccuracies may appear due to JavaScript precision, but the precision is sufficient here.
      let lat = Math.toDegrees(cartographic.latitude);
      viewer.camera.setView({
        destination: Cartesian3.fromDegrees(lon, lat, 1350),
        orientation: {
          heading: Math.toRadians(0.0),
          pitch: Math.toRadians(-90),
          roll: 0.0,
        },
      });


      // viewer.zoomTo(tileset,
      //     new HeadingPitchRange(
      //         0,
      //         -0.5,
      //         350
      //     )
      // );
      // console.log(tileset)
    }

    // //Initialize the processing time to zero
    // let processingTime = 0;
    // let startProcessingTime = 0;
    // let endprocessingTime = 0;
    // let startRequestTilesTime = 0;
    // let endRequestTilesTime = 0;
    // let requestTime = 0;
    // //Check whether any tiles are pending
    // tileset.loadProgress.addEventListener(function (numberOfPendingRequests, numberOfTilesProcessing) {

    //   //Record the processing start time
    //   if ((numberOfPendingRequests != 0) && (numberOfTilesProcessing != 0) && (startProcessingTime == 0)) {
    //     startProcessingTime = new Date().getTime();
    //     console.log("Tile processing start time:" + startProcessingTime)
    //   }

    //   //Record the request start time
    //   if ((numberOfPendingRequests != 0) && (startRequestTilesTime == 0 )) {
    //     startRequestTilesTime = new Date().getTime();
    //     console.log("Tile request start time: " + startRequestTilesTime)
    //   }

    //   if ((numberOfPendingRequests == 0) && (numberOfTilesProcessing != 0) && (endRequestTilesTime == 0 )) {
    //     endRequestTilesTime = new Date().getTime();
    //     // console.log("Tile request end time: " + endRequestTilesTime)
    //     requestTime = endRequestTilesTime - startRequestTilesTime
    //     console.log("Total tile request time: " + requestTime)
    //   }

    //   if ((numberOfPendingRequests === 0) && (numberOfTilesProcessing === 0)) {
    //     startRequestTilesTime = 0;
    //     endRequestTilesTime = 0;
    //     endprocessingTime = new Date().getTime();
    //     // console.log("Tile processing end time: " + endprocessingTime)
    //     processingTime = endprocessingTime - startProcessingTime;
    //     console.log("Total tile processing time: " + processingTime)
    //     // console.log('Stopped loading');
    //     // return;
    //   }

    //   // console.log(`Loading: requests: ${numberOfPendingRequests}, processing: ${numberOfTilesProcessing}`);
    // });

    // Count the actual number of loaded tiles
    // var i = 0;
    // tileset.tileLoad.addEventListener(function (tile) {
    //   i++;
    // });

  
    // Define variables for storing time values
    let time01, time02;
    let hasBeenCalledTwice = false;

    tileset.allTilesLoaded.addEventListener(function () {

      // console.log(i)

      //End time
      endTime = new Date().getTime()
      // console.log(endTime)
      //Rendering time
      if (startTime) {
        var name = 'Rendering time'
        let rendertime = (endTime - startTime) / 1000
        console.log("Rendering time: " + rendertime + " s")
        // SendRenderTime(rendertime)
        if(rendertime > 3){
            SendRenderTime(rendertime)
        }
        else{
            // Set time01 or time02 based on whether the callback has already been called
          if (!time01) {
              // If this is the first execution, set time01
              time01 = rendertime;
              // Set a timer and send time01 after 10 seconds if no second callback occurs
              setTimeout(() => {
                  if (!hasBeenCalledTwice) {
                    SendRenderTime(time01);
                    console.log("Rendering time 01:" + time01 + " s")
                  }
              }, 10000);
          } else {
              // If this is the second execution, set time02 and send it immediately
              time02 = rendertime;
              SendRenderTime(time02);
              console.log("Rendering time 02:" + time02 + " s")
              // Mark that the callback has been called twice
              hasBeenCalledTwice = true;
          }
        }

       
        
        // var screenHeight = viewer.canvas.clientHeight;
        
        // var camera = viewer.scene.camera;
        // var cameraPosition = camera.position;
        // var tileCenter = tileset.boundingSphere.center;
        // var distance = Cesium.Cartesian3.distance(cameraPosition, tileCenter)
        
        // var frustum = camera.frustum;
        // console.log(frustum)
        // var FOV = Cesium.Math.toDegrees(frustum.fov);
        // var aspectRatio = frustum.aspectRatio
        
        // console.log('height:', screenHeight);
        // console.log('distance:', distance);
        // console.log('fov;', FOV);
        // console.log("aspectRatio:", aspectRatio)
        
        // SendRenderTime(rendertime);
        // startTime = null;
      }
    })
  }

  async function getParameters() {
    params = await axios.get("http://localhost:13521/api/data")
        .then(res => {
          console.log(res)
          return res.data
        })
    render()
  }

  function SendRenderTime(rendertime) {
    //test
    axios.post(`http://localhost:8084/cesium/send?message=${gettypeurl}+${rendertime}+${getclientSocket}`)
        //optimize
        // axios.post(`http://192.168.0.5:15005/cesium/sendBO?message=${gettypeurl}+${rendertime}+${getclientSocket}`)
        // render
        // axios.post(`http://localhost:8085/cesium/sendBO?message=${gettypeurl}+${rendertime}+${getclientSocket}`)
        .then(res => {
          if (res.data.status !== 200) {
            return window.alert('Failed to send rendering time!')
          }
          // setTimeout(function(){closePage()},60000);
          closePage();
        })
  }

  var timeId=setTimeout(function(){
    SendRenderTime(120000);
  },30000);

  function closePage() {
    if (navigator.userAgent.indexOf("Firefox") != -1 || navigator.userAgent.indexOf("Chrome") != -1) {
      window.location.href = "about:blank";
    } else {
      window.opener = null;
      window.open("", "_self");
    }
    window.close()
  }

  window.addEventListener("beforeunload",function(){
    console.log("111");
    this.clearTimeout(timeId);
  })
})

</script>
<style>
#cesiumContainer {
  width: 100%;
  height: 100%;
  overflow: hidden;
}
</style> -->