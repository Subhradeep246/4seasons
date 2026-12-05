import type { Component } from "../simulation";
export type Footprint = {
  type: "Feature";
  properties: { bin: number | string; y: number; h: number; name?: string };
  geometry:
    | { type: "MultiPolygon"; coordinates: number[][][][] }
    | { type: "Polygon"; coordinates: number[][][] };
};
export type AtlasData = { type: "FeatureCollection"; features: Footprint[] };
export type Edge = {
  id: string;
  a: [number, number];
  b: [number, number];
  length: number;
  normal: [number, number];
  angle: number;
  courtyard: boolean;
};
export type WindowUnit = {
  id: string;
  edge: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  angle: number;
  normal: [number, number];
};
export type BuildingModel = {
  feature: Footprint;
  name: string;
  bin: string;
  center: [number, number];
  height: number;
  floors: number;
  area: number;
  floorArea: number;
  width: number;
  depth: number;
  roofAnchor: [number, number];
  polygons: [number, number][][][];
  edges: Edge[];
  windows: WindowUnit[];
  components: Component[];
  material: "masonry" | "glass" | "stone";
  year: number | null;
};
let dataPromise: Promise<AtlasData> | undefined;
export function loadAtlas(): Promise<AtlasData> {
  return (dataPromise ??= fetch("/data/nyc-buildings.geojson")
    .then((r) => {
      if (!r.ok) throw new Error("Building geometry could not be loaded.");
      return r.json();
    })
    .catch((e) => {
      dataPromise = undefined;
      throw e;
    }));
}
export function signedArea(ring: number[][]) {
  return (
    ring.reduce((n, p, i) => {
      const q = ring[(i + 1) % ring.length];
      return n + p[0] * q[1] - q[0] * p[1];
    }, 0) / 2
  );
}
export function pointInRing(x: number, y: number, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j];
    if (
      a[1] > y !== b[1] > y &&
      x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]
    )
      inside = !inside;
  }
  return inside;
}
export function polygonsOf(f: Footprint) {
  return f.geometry.type === "MultiPolygon"
    ? f.geometry.coordinates
    : [f.geometry.coordinates];
}
export function findBuilding(
  data: AtlasData,
  lng: number,
  lat: number,
  bin?: string | number,
  toleranceM = 1.5,
): Footprint | null {
  if (bin) {
    const match = data.features.find(
      (f) => String(f.properties.bin) === String(bin),
    );
    if (match) return match;
  }
  let near: Footprint | null = null,
    nearest = toleranceM;
  const sx = 111320 * Math.cos((lat * Math.PI) / 180);
  for (const f of data.features) {
    for (const p of polygonsOf(f)) {
      const ring = p[0];
      const xs = ring.map((v) => v[0]),
        ys = ring.map((v) => v[1]);
      if (
        lng < Math.min(...xs) - toleranceM / sx ||
        lng > Math.max(...xs) + toleranceM / sx ||
        lat < Math.min(...ys) - toleranceM / 111320 ||
        lat > Math.max(...ys) + toleranceM / 111320
      )
        continue;
      if (p.slice(1).some((h) => pointInRing(lng, lat, h))) continue;
      if (
        pointInRing(lng, lat, ring) &&
        !p.slice(1).some((h) => pointInRing(lng, lat, h))
      )
        return f;
      // Snapshot coordinates are rounded to 5 decimals. Permit only a small
      // boundary alignment tolerance, not arbitrary nearest-building selection.
      for (let i = 0; i < ring.length - 1; i++) {
        const ax = (ring[i][0] - lng) * sx,
          az = (ring[i][1] - lat) * 111320,
          dx = (ring[i + 1][0] - ring[i][0]) * sx,
          dz = (ring[i + 1][1] - ring[i][1]) * 111320,
          t = Math.max(
            0,
            Math.min(1, -(ax * dx + az * dz) / (dx * dx + dz * dz || 1)),
          ),
          distance = Math.hypot(ax + dx * t, az + dz * t);
        if (distance < nearest) {
          nearest = distance;
          near = f;
        }
      }
    }
  }
  return near;
}
function cleanRing(ring: [number, number][]) {
  const unique = ring.filter(
    (p, i) =>
      i === 0 ||
      Math.hypot(p[0] - ring[i - 1][0], p[1] - ring[i - 1][1]) > 0.08,
  );
  if (
    unique.length > 2 &&
    Math.hypot(
      unique[0][0] - unique.at(-1)![0],
      unique[0][1] - unique.at(-1)![1],
    ) < 0.08
  )
    unique.pop();
  const simplified = unique.filter((p, i) => {
    const a = unique[(i + unique.length - 1) % unique.length],
      b = unique[(i + 1) % unique.length];
    return (
      Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) >
      0.03
    );
  });
  return simplified.length >= 3 ? simplified : unique;
}
export function createBuildingModel(
  feature: Footprint,
  name?: string,
): BuildingModel {
  const raw = polygonsOf(feature),
    all = raw.flat(2),
    xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1]);
  const center: [number, number] = [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
  ];
  const lonScale = 111320 * Math.cos((center[1] * Math.PI) / 180);
  const polygons = raw.map((p) =>
    p.map((r) =>
      cleanRing(
        r.map(
          (v) =>
            [(v[0] - center[0]) * lonScale, -(v[1] - center[1]) * 111320] as [
              number,
              number,
            ],
        ),
      ),
    ),
  );
  const area = Math.max(
    1,
    polygons.reduce(
      (n, p) =>
        n +
        Math.abs(signedArea(p[0])) -
        p.slice(1).reduce((s, h) => s + Math.abs(signedArea(h)), 0),
      0,
    ),
  );
  const recordedHeight = Number(feature.properties.h),
    height = recordedHeight > 0 ? recordedHeight * 0.3048 : 12;
  const floors = Math.max(1, Math.round(height / 3.3)),
    year = Number(feature.properties.y) || null,
    material = year && year >= 1960 && height > 70 ? "glass" : "masonry";
  const edges: Edge[] = [];
  for (const polygon of polygons)
    polygon.forEach((ring, r) =>
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length],
          dx = b[0] - a[0],
          dz = b[1] - a[1],
          length = Math.hypot(dx, dz);
        if (length < 0.25) return;
        const sign = (Math.sign(signedArea(ring)) || 1) * (r ? -1 : 1);
        edges.push({
          id: `wall-${edges.length}`,
          a,
          b,
          length,
          normal: [(dz / length) * sign, (-dx / length) * sign],
          angle: -Math.atan2(dz, dx),
          courtyard: r > 0,
        });
      }),
    );
  // Openings are inferred, not surveyed. Sampling rows on very tall buildings keeps interaction responsive.
  const maxRows = Math.min(floors, 140),
    totalColumns = edges.reduce(
      (n, e) => n + Math.max(0, Math.floor(e.length / 3)),
      0,
    ),
    stride = Math.max(1, Math.ceil((totalColumns * maxRows) / 6000));
  const windows: WindowUnit[] = [];
  for (const edge of edges) {
    const cols = Math.max(0, Math.floor(edge.length / 3));
    for (let row = 0; row < maxRows; row++)
      for (let col = 0; col < cols; col += stride) {
        const t = (col + 0.5) / cols,
          y = ((row + 0.5) * height) / maxRows;
        if (y < 2.6 && cols < 3) continue;
        windows.push({
          id: `window-${windows.length}`,
          edge: edge.id,
          x: edge.a[0] + (edge.b[0] - edge.a[0]) * t + edge.normal[0] * 0.13,
          y,
          z: edge.a[1] + (edge.b[1] - edge.a[1]) * t + edge.normal[1] * 0.13,
          width:
            material === "glass"
              ? (edge.length / cols) * 0.86
              : Math.min(1.35, (edge.length / cols) * 0.57),
          height:
            material === "glass"
              ? (height / maxRows) * 0.84
              : Math.min(1.8, (height / maxRows) * 0.58),
          angle: edge.angle,
          normal: edge.normal,
        });
      }
  }
  const condition = year && year > 2000 ? 70 : 45,
    age = year ? Math.max(0, 2026 - year) : 30;
  const components: Component[] = [
    {
      id: "roof",
      name: "Roof assembly",
      kind: "roof",
      area,
      condition,
      age: 20,
      floorArea: area * floors,
    },
    ...edges.map((e, i) => ({
      id: e.id,
      name: `${e.courtyard ? "Courtyard" : "Facade"} ${i + 1}`,
      kind: "wall" as const,
      area: Math.max(0.1, e.length * height * 0.72),
      condition,
      age,
    })),
    ...windows.map((w) => ({
      id: w.id,
      name: `Window ${Number(w.id.split("-")[1]) + 1}`,
      kind: "window" as const,
      area: w.width * w.height * stride,
      condition: condition - 5,
      age: 25,
    })),
    {
      id: "heating",
      name: "Heating plant",
      kind: "heating",
      area: Math.max(0.3, (area * floors) / 960),
      condition: 50,
      age: 20,
    },
    {
      id: "cooling",
      name: "Cooling plant",
      kind: "cooling",
      area: Math.max(0.3, (area * floors) / 960),
      condition: 50,
      age: 18,
    },
    {
      id: "door-0",
      name: "Main entry",
      kind: "door",
      area: 4,
      condition: 55,
      age: 20,
    },
    {
      id: "foundation",
      name: "Foundation",
      kind: "foundation",
      area,
      condition: 60,
      age,
    },
  ];
  const coords = polygons.flat(2),
    lx = coords.map((p) => p[0]),
    lz = coords.map((p) => p[1]);
  let roofAnchor: [number, number] = polygons[0][0][0],
    clearance = -1;
  for (let ix = 0; ix < 24; ix++)
    for (let iz = 0; iz < 24; iz++) {
      const x =
          Math.min(...lx) +
          ((Math.max(...lx) - Math.min(...lx)) * (ix + 0.5)) / 24,
        z =
          Math.min(...lz) +
          ((Math.max(...lz) - Math.min(...lz)) * (iz + 0.5)) / 24;
      if (
        !polygons.some(
          (p) =>
            pointInRing(x, z, p[0]) &&
            !p.slice(1).some((h) => pointInRing(x, z, h)),
        )
      )
        continue;
      const distance = Math.min(
        ...edges.map((e) => {
          const dx = e.b[0] - e.a[0],
            dz = e.b[1] - e.a[1],
            t = Math.max(
              0,
              Math.min(
                1,
                ((x - e.a[0]) * dx + (z - e.a[1]) * dz) / (e.length * e.length),
              ),
            );
          return Math.hypot(x - e.a[0] - t * dx, z - e.a[1] - t * dz);
        }),
      );
      if (distance > clearance) {
        clearance = distance;
        roofAnchor = [x, z];
      }
    }
  return {
    feature,
    name:
      name ||
      feature.properties.name ||
      `NYC building · ${feature.properties.bin}`,
    bin: String(feature.properties.bin),
    center,
    height,
    floors,
    area,
    floorArea: area * floors,
    width: Math.max(...lx) - Math.min(...lx),
    depth: Math.max(...lz) - Math.min(...lz),
    roofAnchor,
    polygons,
    edges,
    windows,
    components,
    material,
    year,
  };
}
