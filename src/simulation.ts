export type Kind =
  | "wall"
  | "window"
  | "roof"
  | "heating"
  | "cooling"
  | "door"
  | "foundation";
export type Component = {
  id: string;
  name: string;
  kind: Kind;
  area: number;
  condition: number;
  age: number;
  floorArea?: number;
};
export type Climate = "nyc" | "chicago" | "miami";
export type Policy = "essential" | "balanced" | "performance";
export type Settings = {
  climate: Climate;
  warming: number;
  electricity: number;
  gas: number;
  flood: boolean;
};
export const defaults: Settings = {
  climate: "nyc",
  warming: 0,
  electricity: 0.24,
  gas: 0.065,
  flood: false,
};
export const climates = {
  nyc: { name: "New York, NY", hdd: 2700, cdd: 650 },
  chicago: { name: "Chicago, IL", hdd: 3400, cdd: 550 },
  miami: { name: "Miami, FL", hdd: 100, cdd: 2500 },
};
export const groups: { kind: Kind; name: string; description: string }[] = [
  {
    kind: "roof",
    name: "Roof & insulation",
    description: "Flat roof · 240 m²",
  },
  {
    kind: "wall",
    name: "Exterior walls",
    description: "4 elevations · masonry",
  },
  {
    kind: "window",
    name: "Windows",
    description: "64 individual glazing units",
  },
  {
    kind: "heating",
    name: "Heating system",
    description: "Central gas boiler",
  },
  {
    kind: "cooling",
    name: "Cooling system",
    description: "Rooftop cooling units",
  },
  { kind: "door", name: "Entry doors", description: "2 exterior entrances" },
  {
    kind: "foundation",
    name: "Foundation",
    description: "Basement & flood protection",
  },
];
export const initialComponents: Component[] = [
  {
    id: "roof",
    name: "Flat roof",
    kind: "roof",
    area: 240,
    condition: 42,
    age: 24,
  },
  ...["South", "North", "East", "West"].map((n, i) => ({
    id: `wall-${i}`,
    name: `${n} facade`,
    kind: "wall" as Kind,
    area: i < 2 ? 220 : 155,
    condition: i === 0 ? 38 : 55,
    age: 96,
  })),
  ...Array.from({ length: 64 }, (_, i) => ({
    id: `window-${i}`,
    name: `${["South", "North", "East", "West"][Math.floor(i / 16)]} window ${(i % 16) + 1}`,
    kind: "window" as Kind,
    area: 2.4,
    condition: 35 + (i % 4) * 5,
    age: 32,
  })),
  {
    id: "heating",
    name: "Gas boiler",
    kind: "heating",
    area: 1,
    condition: 33,
    age: 27,
  },
  {
    id: "cooling",
    name: "Rooftop cooling",
    kind: "cooling",
    area: 1,
    condition: 54,
    age: 17,
  },
  ...["Main entry", "Rear entry"].map((n, i) => ({
    id: `door-${i}`,
    name: n,
    kind: "door" as Kind,
    area: 4,
    condition: 48,
    age: 22,
  })),
  {
    id: "foundation",
    name: "Foundation & basement",
    kind: "foundation",
    area: 240,
    condition: 58,
    age: 96,
  },
];
const specs: Record<
  Kind,
  {
    existing: string;
    basic: string;
    better: string;
    cheap: number;
    premium: number;
    unit: string;
  }
> = {
  roof: {
    existing: "Aged bitumen · R-12 insulation",
    basic: "Reflective membrane + insulation",
    better: "High-R roof + solar PV (18 kW)",
    cheap: 85,
    premium: 265,
    unit: "m²",
  },
  wall: {
    existing: "Uninsulated brick masonry",
    basic: "Cavity sealing + interior insulation",
    better: "Continuous exterior mineral wool",
    cheap: 85,
    premium: 175,
    unit: "m²",
  },
  window: {
    existing: "Aged double glazing · leaky seals",
    basic: "Air sealing + secondary glazing",
    better: "Triple-pane low-E replacement",
    cheap: 185,
    premium: 650,
    unit: "m²",
  },
  heating: {
    existing: "Gas boiler · assumed 72% efficiency",
    basic: "Tune-up + weather compensation",
    better: "Air-to-water heat pump · COP 3.0",
    cheap: 8500,
    premium: 92000,
    unit: "system",
  },
  cooling: {
    existing: "Air conditioning · assumed COP 2.4",
    basic: "Service + smart zoning",
    better: "High-efficiency cooling · COP 4.2",
    cheap: 4200,
    premium: 32000,
    unit: "system",
  },
  door: {
    existing: "Uninsulated doors · worn seals",
    basic: "Weatherstripping + door sweep",
    better: "Insulated, thermally broken door",
    cheap: 70,
    premium: 800,
    unit: "m²",
  },
  foundation: {
    existing: "Unsealed penetrations · no backflow valve",
    basic: "Seal penetrations + backflow valve",
    better: "Flood barriers + sump backup",
    cheap: 22,
    premium: 75,
    unit: "m²",
  },
};
export const specification = (kind: Kind) => specs[kind];
export function option(c: Component, policy: Policy, settings: Settings) {
  const premium =
    policy === "performance" ||
    (policy === "balanced" &&
      ((c.kind === "roof" && settings.climate === "miami") ||
        (c.kind === "heating" && c.condition < 45) ||
        (c.kind === "foundation" && settings.flood)));
  const s = specs[c.kind];
  return {
    level: (premium ? 2 : 1) as 1 | 2,
    title: premium ? s.better : s.basic,
    cost: Math.round(
      c.area *
        (premium ? s.premium : s.cheap) *
        (1 + (100 - c.condition) / 500),
    ),
    serviceLife: premium ? 25 : 12,
  };
}
export type Plan = Record<string, 1 | 2>;
export function makePlan(
  components: Component[],
  selected: string[],
  policy: Policy,
  settings: Settings,
): Plan {
  return Object.fromEntries(
    components
      .filter((c) => selected.includes(c.id))
      .map((c) => [c.id, option(c, policy, settings).level]),
  );
}
export function calculate(
  components: Component[],
  settings: Settings,
  plan: Plan = {},
) {
  const scale =
    (components.find((c) => c.kind === "roof")?.floorArea ?? 960) / 960;
  let ua = 110 * scale,
    solar = 0,
    cost = 0;
  const climate = climates[settings.climate];
  const hdd = Math.max(0, climate.hdd - settings.warming * 170),
    cdd = climate.cdd + settings.warming * 145;
  for (const c of components) {
    const l = plan[c.id] ?? 0,
      wear = 1 + (100 - c.condition) / 220;
    const u =
      c.kind === "wall"
        ? [1.5 * wear, 0.48, 0.23]
        : c.kind === "window"
          ? [2.6 * wear, 1.8, 0.85]
          : c.kind === "roof"
            ? [0.6 * wear, 0.23, 0.13]
            : c.kind === "door"
              ? [3 * wear, 1.8, 0.9]
              : null;
    if (u) ua += c.area * u[l];
    if (l) {
      const s = specs[c.kind];
      cost += Math.round(
        c.area *
          (l === 2 ? s.premium : s.cheap) *
          (1 + (100 - c.condition) / 500),
      );
    }
    if (c.kind === "roof" && l === 2)
      solar = ((settings.climate === "miami" ? 24500 : 21000) * c.area) / 240;
  }
  const heat = (ua * hdd * 24) / 1000,
    cool = (ua * cdd * 24) / 1000 + (12000 + cdd * 8) * scale;
  const hp = plan.heating === 2,
    efficiency = plan.heating === 1 ? 0.84 : 0.72;
  const gas = hp ? 0 : heat / efficiency;
  const electric = Math.max(
    0,
    12000 * scale +
      cool / (plan.cooling === 2 ? 4.2 : plan.cooling === 1 ? 2.8 : 2.4) +
      (hp ? heat / (settings.climate === "chicago" ? 2.6 : 3) : 0) -
      solar,
  );
  return {
    cost,
    bill: gas * settings.gas + electric * settings.electricity,
    carbon: (gas * 0.181 + electric * 0.23) / 1000,
    energy: gas + electric,
    heat,
    solar,
    ua,
  };
}
export const money = (v: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(v);
export function evaluate(
  components: Component[],
  settings: Settings,
  plan: Plan,
) {
  const before = calculate(components, settings),
    after = calculate(components, settings, plan);
  const saving = before.bill - after.bill;
  return {
    before,
    after,
    saving,
    carbonSaved: before.carbon - after.carbon,
    energyPercent: ((before.energy - after.energy) / before.energy) * 100,
    payback: saving > 0 ? after.cost / saving : null,
  };
}
