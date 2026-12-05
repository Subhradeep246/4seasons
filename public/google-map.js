// One Maps JS runtime per iframe allows key replacement without persisting keys.
(() => {
  let started = false,
    failed = false;
  let activeMap = null,
    pendingTarget = null;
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
      const { Map3DElement } = await google.maps.importLibrary("maps3d");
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
      if (pendingTarget) flyTo(pendingTarget);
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
