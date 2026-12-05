// One Maps JS runtime per iframe allows key replacement without persisting keys.
(() => {
  let started = false,
    failed = false;
  let activeMap = null,
    pendingTarget = null;
  let maps3d = null, inspection = null, modelElement = null, modelSrc = "", focused = "";
  let polygons = [];
  function clearInspection() {
    modelElement?.remove();modelElement=null;modelSrc="";
    polygons.forEach(p=>p.remove());polygons=[];
  }
  function updateInspection(next) {
    inspection=next;
    if(!activeMap||!maps3d) return;
    if(!next) {
      clearInspection();
      if(focused) {focused="";if(pendingTarget)flyTo(pendingTarget);else if(typeof activeMap.flyCameraTo==="function")activeMap.flyCameraTo({endCamera:{center:activeMap.center,range:650,tilt:58,heading:335},durationMillis:1000});}
      return;
    }
    if(modelSrc!==next.src) {
      clearInspection();modelSrc=next.src;
      if(maps3d.Model3DElement) {
        modelElement=new maps3d.Model3DElement({src:next.src,position:{lat:next.lat,lng:next.lng,altitude:.4},altitudeMode:"RELATIVE_TO_GROUND",scale:1,orientation:{heading:0,tilt:0,roll:0}});
        modelElement.setAttribute("data-building-bin",next.bin);
        modelElement.addEventListener("gmp-error",()=>notify("model-error"));
        activeMap.append(modelElement);
      }
      if(maps3d.Polygon3DInteractiveElement) for(const surface of next.surfaces || []) {
        const polygon=new maps3d.Polygon3DInteractiveElement({path:surface.path,...(surface.innerPaths?.length?{innerPaths:surface.innerPaths}:{}),altitudeMode:"RELATIVE_TO_GROUND",fillColor:"#ffffff01",strokeColor:"#ffffff00",strokeWidth:0,drawsOccludedSegments:false});
        polygon.dataset.componentId=surface.id;
        polygon.addEventListener("gmp-click",e=>{e.stopPropagation();e.preventDefault();notify("component",{id:surface.id,multi:!!(e.domEvent?.shiftKey||e.domEvent?.ctrlKey||e.domEvent?.metaKey)});});
        activeMap.append(polygon);polygons.push(polygon);
      }
    }
    const selected=new Set(next.selected||[]);
    polygons.forEach(p=>{
      const on=selected.has(p.dataset.componentId);
      p.fillColor=on?"#ecc47bd9":"#ffffff01";
      p.strokeColor=on?"#ffe0a8":"#ffffff00";
      p.strokeWidth=on?1.5:0;
    });
    const key=next.bin+":"+next.reset;
    if(focused!==key) {
      focused=key;
      const camera={center:{lat:next.lat,lng:next.lng,altitude:20+next.height*.45},range:Math.max(150,next.span*2.6),tilt:62,heading:335};
      if(typeof activeMap.flyCameraTo==="function") activeMap.flyCameraTo({endCamera:camera,durationMillis:1400});
      else activeMap.center=camera.center;
    }
  }
  function flyTo(target) {
    pendingTarget = target;
    if (!activeMap) return;
    const camera = {
      center: { lat: target.lat, lng: target.lng, altitude: 0 },
      range: 650,
      tilt: 58,
      heading: 335,
    };
    if (typeof activeMap.flyCameraTo === "function")
      activeMap.flyCameraTo({ endCamera: camera, durationMillis: 1400 });
    else activeMap.center = camera.center;
    pendingTarget = null;
  }
  const notify = (type, data = {}) =>
    parent.postMessage(
      { channel: "forma-map", type, ...data },
      location.origin,
    );
  const fail = (message) => {
    failed = true;
    notify("error", { message });
  };
  window.gm_authFailure = () =>
    fail(
      "Google Maps access was denied. Check Maps JavaScript API access, demo-key quota, and website restrictions.",
    );
  window.initFormaMap = async () => {
    try {
      maps3d = await google.maps.importLibrary("maps3d");
      const { Map3DElement } = maps3d;
      if (failed) return;
      const map = new Map3DElement({
        center: { lat: 40.787, lng: -73.9754, altitude: 35 },
        range: 650,
        tilt: 58,
        heading: 335,
        mode: "HYBRID",
        qualityMode: "FIDELITY",
        gestureHandling: "COOPERATIVE",
      });
      map.setAttribute(
        "aria-label",
        "Explore New York in Google photorealistic 3D",
      );
      map.addEventListener("gmp-error", () =>
        fail(
          "Google 3D could not initialize. Check API access and WebGL support.",
        ),
      );
      map.addEventListener("gmp-steadychange", (event) => {
        if (event.isSteady && !failed) notify("loaded");
      });
      map.addEventListener("gmp-click", (event) => {
        if (!event.position) return;
        event.preventDefault();
        const p = event.position;
        const lat = typeof p.lat === "function" ? p.lat() : p.lat;
        const lng = typeof p.lng === "function" ? p.lng() : p.lng;
        if (Number.isFinite(lat) && Number.isFinite(lng))
          notify("pick", { lat, lng });
      });
      document.getElementById("map").replaceChildren(map);
      activeMap = map;
      if (inspection) updateInspection(inspection);
      else if (pendingTarget) flyTo(pendingTarget);
    } catch {
      fail(
        "Unable to load Google 3D. Check Maps JavaScript API access and browser support.",
      );
    }
  };
  window.addEventListener("message", (event) => {
    if (
      event.origin !== location.origin ||
      event.source !== parent ||
      event.data?.channel !== "forma-map" ||
      !event.data
    )
      return;
    if (event.data.type === "flyTo") {
      if (
        Number.isFinite(event.data.lat) &&
        Number.isFinite(event.data.lng) &&
        Math.abs(event.data.lat) <= 90 &&
        Math.abs(event.data.lng) <= 180
      )
        flyTo({ lat: event.data.lat, lng: event.data.lng });
      return;
    }
    if(event.data.type==="inspection") {
      const data=event.data.data;
      if(data===null) updateInspection(null);
      else if(data && typeof data.bin==="string" && typeof data.src==="string" && data.src.startsWith("blob:"+location.origin+"/") && Number.isFinite(data.lat) && Number.isFinite(data.lng) && Number.isFinite(data.height) && Number.isFinite(data.span) && Array.isArray(data.surfaces)) updateInspection(data);
      return;
    }
    if (event.data.type !== "configure" || started) return;
    const key = event.data.apiKey;
    if (typeof key !== "string" || !key.trim()) return;
    started = true;
    const script = document.createElement("script");
    const url = new URL("https://maps.googleapis.com/maps/api/js");
    url.search = new URLSearchParams({
      key,
      v: "beta",
      loading: "async",
      callback: "initFormaMap",
    }).toString();
    script.src = url.href;
    script.async = true;
    script.onerror = () =>
      fail("Unable to reach Google Maps. Check your network and try again.");
    document.head.append(script);
  });
  notify("ready");
})();
