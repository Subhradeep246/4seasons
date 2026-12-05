import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialComponents as cs,
  defaults,
  calculate,
  evaluate,
  makePlan,
  option,
} from "../src/simulation.ts";
test("baseline is finite, positive, and equals an empty retrofit", () => {
  const a = calculate(cs, defaults);
  assert.deepEqual(a, calculate(cs, defaults, {}));
  for (const k of ["bill", "carbon", "energy", "heat", "ua"])
    assert.ok(Number.isFinite(a[k]) && a[k] > 0, k);
  assert.equal(a.cost, 0);
});
test("component IDs are unique and every one supports priced upgrades", () => {
  assert.equal(new Set(cs.map((c) => c.id)).size, cs.length);
  for (const c of cs) {
    assert.ok(option(c, "essential", defaults).cost > 0);
    assert.ok(
      option(c, "performance", defaults).cost >=
        option(c, "essential", defaults).cost,
    );
  }
});
test("whole-building upgrade reduces load, energy and carbon without double counting", () => {
  const all = cs.map((c) => c.id),
    p = makePlan(cs, all, "performance", defaults),
    r = evaluate(cs, defaults, p);
  assert.ok(r.after.ua < r.before.ua);
  assert.ok(r.after.energy < r.before.energy);
  assert.ok(r.after.carbon < r.before.carbon);
  assert.equal(
    r.before.energy - r.after.energy,
    (r.before.energy * r.energyPercent) / 100,
  );
  assert.ok(r.after.energy >= 0);
  assert.ok(r.after.cost > 0);
});
test("poor condition increases load and repair cost", () => {
  const good = cs.map((c) => ({ ...c, condition: 100 })),
    bad = cs.map((c) => ({ ...c, condition: 0 }));
  assert.ok(calculate(bad, defaults).energy > calculate(good, defaults).energy);
  assert.ok(
    option(bad[0], "essential", defaults).cost >
      option(good[0], "essential", defaults).cost,
  );
});
test("climate and energy prices materially change outcomes", () => {
  const ny = calculate(cs, defaults),
    miami = calculate(cs, { ...defaults, climate: "miami" }),
    cold = calculate(cs, { ...defaults, climate: "chicago" });
  assert.ok(cold.heat > ny.heat);
  assert.ok(miami.heat < ny.heat);
  assert.ok(calculate(cs, { ...defaults, electricity: 1 }).bill > ny.bill);
  assert.ok(calculate(cs, { ...defaults, warming: 3 }).heat < ny.heat);
});
test("climate-fit rules select flood protection and hot-climate roof PV", () => {
  const f = cs.find((c) => c.id === "foundation");
  assert.equal(option(f, "balanced", defaults).level, 1);
  assert.equal(option(f, "balanced", { ...defaults, flood: true }).level, 2);
  assert.equal(
    option(cs[0], "balanced", { ...defaults, climate: "miami" }).level,
    2,
  );
});
test("single selected window has a single-unit cost; unselected components stay unchanged", () => {
  const p = makePlan(cs, ["window-0"], "essential", defaults);
  assert.deepEqual(Object.keys(p), ["window-0"]);
  assert.equal(
    calculate(cs, defaults, p).cost,
    option(
      cs.find((c) => c.id === "window-0"),
      "essential",
      defaults,
    ).cost,
  );
});
test("non-energy resilience intervention has no fabricated energy payback", () => {
  const p = makePlan(cs, ["foundation"], "performance", {
      ...defaults,
      flood: true,
    }),
    r = evaluate(cs, defaults, p);
  assert.equal(r.saving, 0);
  assert.equal(r.payback, null);
  assert.ok(r.after.cost > 0);
});
