import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { loadAtlas, type Footprint } from "../lib/buildings";
import { InspectionLayer } from "../lib/inspectionLayer";
import type { InspectionState } from "../lib/inspectionMesh";
maplibregl.setWorkerUrl(workerUrl);
type Props = {
  active: boolean;
  onSelect: (feature: Footprint, name?: string) => void;
  selectedBin?: string;
  flyTo?: [number, number];
  onReady?: (count: number) => void;
  inspection: InspectionState | null;
  onComponent: (id: string, multi: boolean) => void;
  reset: number;
};
export default function AtlasMap({
  active,
  onSelect,
  selectedBin,
  flyTo,
  onReady,
  inspection,
  onComponent,
  reset,
}: Props) {
  const container = useRef<HTMLDivElement>(null),
    mapRef = useRef<maplibregl.Map | null>(null),
    pick = useRef(onSelect),
    ready = useRef(onReady),
    [error, setError] = useState(""),
    [count, setCount] = useState(0),
    inspectionRef = useRef(inspection),
    componentPick = useRef(onComponent),
    layer = useRef<InspectionLayer | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  inspectionRef.current = inspection;
  componentPick.current = onComponent;
  pick.current = onSelect;
  ready.current = onReady;
  useEffect(() => {
    if (!container.current) return;
    let dead = false;
    const map = new maplibregl.Map({
      container: container.current,
      center: [-73.9857, 40.7484],
      zoom: 15.1,
      pitch: 62,
      bearing: -25,
      maxPitch: 75,
      minZoom: 10,
      maxZoom: 20,
      attributionControl: false,
      canvasContextAttributes: { antialias: true },
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution:
              '© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a> · Buildings © <a href="https://data.cityofnewyork.us/d/5zhs-2jue">NYC DOITT</a>',
          },
        },
        layers: [
          {
            id: "background",
            type: "background",
            paint: { "background-color": "#101714" },
          },
          {
            id: "base",
            type: "raster",
            source: "osm",
            layout: { visibility: activeRef.current ? "visible" : "none" },
            paint: { "raster-opacity": 0.2, "raster-saturation": -1 },
          },
        ],
        light: {
          anchor: "viewport",
          color: "#fff1d6",
          intensity: 0.45,
          position: [1.5, 170, 40],
        },
      },
    });
    mapRef.current = map;
    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-left",
    );
    map.on("load", async () => {
      try {
        const data = await loadAtlas();
        if (dead) return;
        map.addSource("buildings", {
          type: "geojson",
          data: data as any,
          promoteId: "bin",
        });
        map.addLayer({
          id: "building-extrusions",
          type: "fill-extrusion",
          source: "buildings",
          paint: {
            "fill-extrusion-height": [
              "*",
              ["max", 3, ["coalesce", ["get", "h"], 30]],
              0.3048,
            ],
            "fill-extrusion-base": 0,
            "fill-extrusion-opacity": 0.97,
            "fill-extrusion-color": [
              "case",
              ["boolean", ["feature-state", "selected"], false],
              "#dfbc75",
              [
                "step",
                ["coalesce", ["get", "y"], 1900],
                "#796650",
                1900,
                "#b28b63",
                1930,
                "#9a8163",
                1960,
                "#79938b",
                2000,
                "#b6b5a5",
              ],
            ],
            "fill-extrusion-vertical-gradient": true,
          },
        });
        map.addLayer({
          id: "building-outline",
          type: "line",
          source: "buildings",
          filter: ["==", ["get", "bin"], -1],
          paint: {
            "line-color": "#ffe1a2",
            "line-width": 2.5,
            "line-opacity": 0.9,
          },
        });
        const meshLayer = new InspectionLayer((id, multi) => componentPick.current(id, multi));
        layer.current = meshLayer;
        map.addLayer(meshLayer);
        if (inspectionRef.current) meshLayer.update(inspectionRef.current);
        const markRendered = () => {
          if (
            !dead &&
            map.isSourceLoaded("buildings") &&
            map.queryRenderedFeatures({ layers: ["building-extrusions"] })
              .length
          ) {
            setCount(data.features.length);
            ready.current?.(data.features.length);
            map.off("render", markRendered);
          }
        };
        map.on("render", markRendered);
        map.on("click", (event) => {
          if (meshLayer.pick(event.point, event.originalEvent.shiftKey || event.originalEvent.ctrlKey || event.originalEvent.metaKey)) return;
          const f = map.queryRenderedFeatures(event.point, { layers: ["building-extrusions"] })[0];
          if (!f) return;
          const match = data.features.find(
            (b) => String(b.properties.bin) === String(f.properties.bin),
          );
          if (match) pick.current(match);
        });
        map.on("mouseenter", "building-extrusions", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "building-extrusions", () => {
          map.getCanvas().style.cursor = "";
        });
      } catch {
        if (!dead)
          setError(
            "Building atlas could not load. Try Google 3D or reload the map.",
          );
      }
    });
    return () => {
      dead = true;
      map.remove();
      mapRef.current = null;
      layer.current = null;
    };
  }, []);
  useEffect(() => {
    const map=mapRef.current;
    if(map?.getLayer("base")) map.setLayoutProperty("base","visibility",active?"visible":"none");
  },[active,count]);
  useEffect(() => {
    layer.current?.update(inspection);
    const map = mapRef.current;
    if (!map?.getLayer("building-extrusions")) return;
    map.setFilter("building-extrusions", inspection ? ["!=", ["to-string", ["get", "bin"]], inspection.model.bin] : null);
  }, [inspection, count]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !count || !map.isStyleLoaded() || !map.getSource("buildings")) return;
    if (selectedBin) {
      map.setFeatureState(
        { source: "buildings", id: Number(selectedBin) },
        { selected: true },
      );
      map.setFilter("building-outline", [
        "==",
        ["get", "bin"],
        Number(selectedBin),
      ]);
    }
    else map.setFilter("building-outline", ["==", ["get", "bin"], -1]);
    return () => {
      if (selectedBin && map.isStyleLoaded() && map.getSource("buildings"))
        map.setFeatureState(
          { source: "buildings", id: Number(selectedBin) },
          { selected: false },
        );
    };
  }, [selectedBin, count]);
  useEffect(() => {
    if (flyTo && !inspectionRef.current)
      mapRef.current?.flyTo({
        center: flyTo,
        zoom: 17,
        pitch: 62,
        duration: 1400,
      });
  }, [flyTo]);
  const focusedBin = inspection?.model.bin;
  useEffect(() => {
    const map = mapRef.current, model = inspectionRef.current?.model;
    if (!map || !count) return;
    if (!model) { if (flyTo) map.easeTo({ zoom: 16.4, duration: 1000 }); return; }
    const size = Math.max(model.width, model.depth, model.height * .8);
    const usableWidth = Math.max(280, map.getCanvas().clientWidth - (innerWidth > 900 ? 700 : 40));
    const zoom = Math.max(14, Math.min(20, Math.log2(40075016.686 * Math.cos(model.center[1] * Math.PI / 180) * Math.min(usableWidth, innerHeight * .6) / (512 * size * .9))));
    map.flyTo({ center: model.center, zoom, pitch: 62, bearing: -25, duration: 1400 });
  }, [focusedBin, reset, count]);
  return (
    <div className="atlas-map" data-atlas-ready={!!count} data-inspection-bin={focusedBin || ""}>
      <div ref={container} className="atlas-surface" />
      {!count && !error && (
        <div className="map-loading">
          <span className="spinner" /> Loading 44,503 NYC building footprints…
        </div>
      )}
      {error && <div className="map-loading">{error}</div>}
    </div>
  );
}
