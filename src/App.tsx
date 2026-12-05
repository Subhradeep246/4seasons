import {
  Component as ReactComponent,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import type { GoogleRenderer } from "./components/GoogleContext";
import {
  ArrowUpRight,
  Box,
  Layers3,
  Leaf,
  MapPin,
  ChevronDown,
  ChevronRight,
  Check,
  Plus,
  Minus,
  RotateCcw,
  Maximize2,
  MousePointer2,
  SquareStack,
  Sun,
  Wind,
  Droplets,
  Settings2,
  X,
  Download,
  Bookmark,
  Move3D,
  SlidersHorizontal,
  CircleHelp,
  ScanLine,
  Building2,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  ThermometerSun,
  Wallet,
  Zap,
  ShieldCheck,
} from "lucide-react";
import BuildingScene from "./components/BuildingScene";
import {
  initialComponents,
  groups,
  defaults,
  climates,
  specification,
  option,
  calculate,
  evaluate,
  makePlan,
  money,
} from "./simulation";
import type { Component, Settings, Climate, Policy } from "./simulation";
const GoogleContext = lazy(() => import("./components/GoogleContext"));
type Saved = {
  name: string;
  date: string;
  components: Component[];
  settings: Settings;
  selected: string[];
  policy: Policy;
};
class SceneBoundary extends ReactComponent<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="map-message">
        The 3D renderer could not start. Enable hardware acceleration and
        reload. Component selection and the simulator remain available in the
        panels.
      </div>
    ) : (
      this.props.children
    );
  }
}
const policies: {
  id: Policy;
  name: string;
  tag: string;
  description: string;
}[] = [
  {
    id: "essential",
    name: "Essential",
    tag: "Lowest upfront cost",
    description: "Repair, seal, and improve what is already there.",
  },
  {
    id: "balanced",
    name: "Climate fit",
    tag: "Condition + climate",
    description: "Targeted replacements for poor condition and exposure.",
  },
  {
    id: "performance",
    name: "Deep retrofit",
    tag: "Highest efficiency",
    description: "High-performance envelope and electric systems.",
  },
];
function loadSaved(): Saved[] {
  try {
    return JSON.parse(localStorage.getItem("forma-scenarios") || "[]");
  } catch {
    return [];
  }
}
export default function App() {
  const [focused, setFocused] = useState(false),
    [components, setComponents] = useState(initialComponents),
    [selected, setSelected] = useState<string[]>([]),
    [multi, setMulti] = useState(false),
    [explode, setExplode] = useState(false),
    [thermal, setThermal] = useState(false),
    [settings, setSettings] = useState<Settings>(defaults),
    [policy, setPolicy] = useState<Policy>("balanced"),
    [simulated, setSimulated] = useState(false),
    [preview, setPreview] = useState(false),
    [modal, setModal] = useState<
      "climate" | "maps" | "method" | "scenarios" | null
    >(null),
    [saved, setSaved] = useState<Saved[]>(loadSaved),
    [toast, setToast] = useState(""),
    [query, setQuery] = useState(""),
    [reset, setReset] = useState(0),
    [zoom, setZoom] = useState(1),
    [collapsed, setCollapsed] = useState(false),
    [map, setMap] = useState(false),
    [apiKey, setApiKey] = useState(
      import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    ),
    [keyDraft, setKeyDraft] = useState(""),
    [googleRenderer, setGoogleRenderer] =
      useState<GoogleRenderer>("javascript"),
    [location, setLocation] = useState<[number, number] | null>(null);
  const chosen = components.filter((c) => selected.includes(c.id)),
    plan = useMemo(
      () => makePlan(components, selected, policy, settings),
      [components, selected, policy, settings],
    ),
    result = evaluate(components, settings, simulated ? plan : {}),
    baseline = calculate(components, settings);
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog?.querySelector<HTMLElement>("button")?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModal(null);
      if (e.key === "Tab" && dialog) {
        const nodes = [
          ...dialog.querySelectorAll<HTMLElement>(
            "button:not([disabled]),input,select,a[href]",
          ),
        ].filter((n) => n.getClientRects().length);
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, [modal]);
  const avg = chosen.length
    ? Math.round(chosen.reduce((a, c) => a + c.condition, 0) / chosen.length)
    : 0;
  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3600);
  }
  function invalidate() {
    setSimulated(false);
    setPreview(false);
  }
  function pick(id: string, modifier = false) {
    setFocused(true);
    invalidate();
    setSelected((s) =>
      multi || modifier
        ? s.includes(id)
          ? s.filter((x) => x !== id)
          : [...s, id]
        : s.length === 1 && s[0] === id
          ? []
          : [id],
    );
  }
  function pickGroup(kind: Component["kind"]) {
    const ids = components.filter((c) => c.kind === kind).map((c) => c.id);
    setFocused(true);
    invalidate();
    setSelected((s) =>
      ids.every((id) => s.includes(id))
        ? s.filter((x) => !ids.includes(x))
        : multi
          ? [...new Set([...s, ...ids])]
          : ids,
    );
  }
  function patch(values: Partial<Component>) {
    setComponents((cs) =>
      cs.map((c) => (selected.includes(c.id) ? { ...c, ...values } : c)),
    );
    invalidate();
  }
  function patchSettings(values: Partial<Settings>) {
    setSettings((s) => ({ ...s, ...values }));
    invalidate();
  }
  function save() {
    const record: Saved = {
      name: `${policies.find((p) => p.id === policy)!.name} · ${selected.length} components`,
      date: new Date().toLocaleString(),
      components,
      settings,
      selected,
      policy,
    };
    const next = [record, ...saved].slice(0, 12);
    try {
      localStorage.setItem("forma-scenarios", JSON.stringify(next));
      setSaved(next);
      notify("Scenario saved on this device");
    } catch {
      notify("Device storage is unavailable. Use Export instead.");
    }
  }
  function exportReport() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            project: "Forma concept building",
            location,
            model:
              "Illustrative whole-building degree-day model; not an engineering audit",
            settings,
            components,
            selected,
            policy,
            upgrades: simulated ? plan : {},
            results: result,
            assumptions: {
              floorAreaM2: 960,
              gasCarbonKgPerKWh: 0.181,
              electricCarbonKgPerKWh: 0.23,
              climateData:
                "Editable illustrative degree-day presets; not live weather",
              costs:
                "Illustrative installed unit costs; no incentives, financing, tax, or contingency",
            },
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "forma-retrofit-scenario.json";
    a.click();
    URL.revokeObjectURL(a.href);
    notify("Scenario exported");
  }
  const groupIcon = (kind: string) =>
    kind === "roof"
      ? Layers3
      : kind === "wall"
        ? Box
        : kind === "window"
          ? ScanLine
          : kind === "heating"
            ? ThermometerSun
            : kind === "cooling"
              ? Wind
              : kind === "foundation"
                ? ShieldCheck
                : Building2;
  return (
    <div className="app">
      <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setFocused(false);
            setMap(false);
          }}
        >
          <span className="brand-mark">
            <Box size={26} strokeWidth={1.5} />
          </span>
          <span>
            forma<span className="brand-period">.</span>
          </span>
          <span className="studio-label">STUDIO</span>
        </a>
        <div className="workspace-label">YOUR WORKSPACE</div>
        <button
          className="project-switch"
          onClick={() => setModal("scenarios")}
        >
          <span className="project-icon">
            <Building2 size={19} />
          </span>
          <span>
            Climate retrofit<small>Concept project / 001</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <div className="sidebar-rule" />
        <div className="section-title">
          <span>BUILDING COMPONENTS</span>
          <span>{components.length}</span>
        </div>
        <div className="component-search">
          <Search size={15} />
          <input
            aria-label="Filter components"
            placeholder="Find a component…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span>⌕</span>
        </div>
        <div className="component-groups">
          {groups
            .filter((g) => g.name.toLowerCase().includes(query.toLowerCase()))
            .map((g) => {
              const subset = components.filter((c) => c.kind === g.kind),
                count = subset.filter((c) => selected.includes(c.id)).length,
                Icon = groupIcon(g.kind);
              return (
                <button
                  key={g.kind}
                  className={`component-group ${count ? "active" : ""}`}
                  aria-pressed={count === subset.length}
                  onClick={() => pickGroup(g.kind)}
                >
                  <Icon size={19} />
                  <span>
                    {g.name}
                    <small>{g.description}</small>
                  </span>
                  <span className={`checkbox ${count ? "checked" : ""}`}>
                    {count > 0 ? <Check size={12} /> : null}
                  </span>
                </button>
              );
            })}
        </div>
        <button
          className="select-all"
          onClick={() => {
            setFocused(true);
            invalidate();
            setSelected(
              selected.length === components.length
                ? []
                : components.map((c) => c.id),
            );
          }}
        >
          <SquareStack size={15} />
          {selected.length === components.length
            ? "Deselect all components"
            : "Select whole building"}
        </button>
        <div className="sidebar-bottom">
          <div className="climate-card">
            <div>
              <Sun size={18} />
              <span>LOCAL CLIMATE</span>
              <button
                aria-label="Edit climate"
                onClick={() => setModal("climate")}
              >
                <Settings2 size={15} />
              </button>
            </div>
            <strong>{climates[settings.climate].name}</strong>
            <p>
              {settings.climate === "miami"
                ? "Hot, humid · cooling dominant"
                : settings.climate === "chicago"
                  ? "Cold winters · heating dominant"
                  : "Mixed humid · heating + cooling"}
            </p>
            <div className="climate-mini">
              <span>
                <ThermometerSun size={14} />
                {settings.warming
                  ? `+${settings.warming}°C scenario`
                  : "Present-day scenario"}
              </span>
            </div>
          </div>
          <button className="help-link" onClick={() => setModal("method")}>
            <CircleHelp size={17} /> How the simulation works{" "}
            <ArrowUpRight size={14} />
          </button>
          <div className="profile">
            <div>FS</div>
            <span>
              Forma Studio<small>Design a better existing.</small>
            </span>
            <span className="beta">BETA</span>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              aria-label="Toggle sidebar"
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? (
                <PanelLeftOpen size={19} />
              ) : (
                <PanelLeftClose size={19} />
              )}
            </button>
            <span>Workspace</span>
            <ChevronRight size={13} />
            <strong>Building explorer</strong>
          </div>
          <nav>
            <button onClick={() => setModal("scenarios")}>
              <Bookmark size={16} /> Scenarios <span>{saved.length}</span>
            </button>
            <button onClick={() => setModal("method")} className="method-nav">
              Methodology
            </button>
            <button className="export-button" onClick={exportReport}>
              <Download size={15} /> Export
            </button>
          </nav>
        </header>
        <div className="page-heading">
          <div>
            <div className="eyebrow">
              <span /> BUILDING INTELLIGENCE, BETTER FUTURES
            </div>
            <h1>Small changes. Lasting impact.</h1>
            <p>Understand your building. Explore what it could become.</p>
          </div>
          <button
            className="location-button"
            onClick={() => setModal("climate")}
          >
            <MapPin size={16} />
            {climates[settings.climate].name}
            <ChevronDown size={15} />
          </button>
        </div>
        <main className="workspace">
          <section className="viewport-column">
            <div className="viewport">
              <div className="viewport-top">
                <div className="view-switch">
                  <button
                    className={!map ? "active" : ""}
                    onClick={() => setMap(false)}
                  >
                    <Box size={15} /> 3D model
                  </button>
                  <button
                    className={map ? "active" : ""}
                    onClick={() => {
                      if (apiKey) {
                        setMap(true);
                        setFocused(false);
                      } else setModal("maps");
                    }}
                  >
                    <MapPin size={15} /> Google Maps{" "}
                    {!apiKey && <span className="key-tag">API</span>}
                  </button>
                  <button
                    aria-label="Map settings"
                    title="Map settings"
                    onClick={() => setModal("maps")}
                  >
                    <Settings2 size={15} />
                  </button>
                </div>
                <span className="render-quality">
                  <span /> HIGH QUALITY
                </span>
              </div>
              <SceneBoundary>
                {map ? (
                  <Suspense
                    fallback={
                      <div className="map-message">Loading map renderer…</div>
                    }
                  >
                    <GoogleContext
                      apiKey={apiKey}
                      renderer={googleRenderer}
                      onInspect={(lat, lng) => {
                        setLocation([lat, lng]);
                        setMap(false);
                        setFocused(true);
                        notify(
                          "Map location linked. Inspection uses the editable concept model.",
                        );
                      }}
                    />
                  </Suspense>
                ) : (
                  <BuildingScene
                    focused={focused}
                    selected={selected}
                    onSelect={pick}
                    onFocus={() => setFocused(true)}
                    explode={explode}
                    thermal={thermal}
                    plan={simulated && preview ? plan : {}}
                    reset={reset}
                    zoom={zoom}
                  />
                )}
              </SceneBoundary>
              {!map && (
                <>
                  <div className="model-caption">
                    <span className="model-category">
                      {focused
                        ? "COMPONENT INSPECTION"
                        : "NEIGHBORHOOD EXPLORER"}
                    </span>
                    <h2>
                      {focused
                        ? "A closer look. A better building."
                        : "Every building has potential."}
                    </h2>
                    <p>
                      {focused
                        ? "Select a surface or system to explore an upgrade."
                        : "Click the building to begin your retrofit."}
                    </p>
                  </div>
                  <div className="viewport-toolbar">
                    <button
                      title="Reset camera"
                      aria-label="Reset camera"
                      onClick={() => {
                        setReset((r) => r + 1);
                        setZoom(1);
                      }}
                    >
                      <RotateCcw size={18} />
                    </button>
                    <i />
                    <button
                      title="Zoom in"
                      aria-label="Zoom in"
                      onClick={() => setZoom((z) => Math.max(0.55, z - 0.15))}
                    >
                      <Plus size={19} />
                    </button>
                    <button
                      title="Zoom out"
                      aria-label="Zoom out"
                      onClick={() => setZoom((z) => Math.min(2, z + 0.15))}
                    >
                      <Minus size={19} />
                    </button>
                    <i />
                    <button
                      className={focused ? "on" : ""}
                      title={
                        focused ? "Return to neighborhood" : "Isolate building"
                      }
                      aria-label={
                        focused ? "Return to neighborhood" : "Isolate building"
                      }
                      onClick={() => setFocused(!focused)}
                    >
                      <Maximize2 size={18} />
                    </button>
                    <button
                      className={explode ? "on" : ""}
                      title="Exploded view"
                      aria-label="Exploded view"
                      aria-pressed={explode}
                      onClick={() => {
                        setFocused(true);
                        setExplode(!explode);
                      }}
                    >
                      <Layers3 size={18} />
                    </button>
                    <button
                      className={thermal ? "on" : ""}
                      title="Heat loss visualization"
                      aria-label="Heat loss visualization"
                      aria-pressed={thermal}
                      onClick={() => setThermal(!thermal)}
                    >
                      <ThermometerSun size={18} />
                    </button>
                  </div>
                  <div className="selection-tools">
                    <button
                      className={!multi ? "active" : ""}
                      onClick={() => setMulti(false)}
                    >
                      <MousePointer2 size={14} /> Single
                    </button>
                    <button
                      className={multi ? "active" : ""}
                      onClick={() => setMulti(true)}
                    >
                      <SquareStack size={14} /> Multi-select
                    </button>
                  </div>
                  <div className="viewport-bottom">
                    <span>
                      <Move3D size={14} /> Drag to orbit <b>·</b> Scroll to zoom
                    </span>
                    <span className="compass">
                      N <span>⌁</span>
                    </span>
                    <span>
                      CONCEPT MODEL ·{" "}
                      {location
                        ? `${location[0].toFixed(4)}, ${location[1].toFixed(4)}`
                        : "EDITABLE ASSUMPTIONS"}
                    </span>
                  </div>
                </>
              )}
              {thermal && !map && (
                <div className="thermal-legend">
                  <span>Illustrative heat loss</span>
                  <div />
                  <small>
                    Lower <span>Higher</span>
                  </small>
                </div>
              )}
            </div>
            <div className="building-strip">
              <span className="building-badge">
                <Building2 size={23} />
              </span>
              <div>
                <h3>
                  Pre-war multifamily <span>CONCEPT BUILDING</span>
                </h3>
                <p>
                  4 stories <b>·</b> 960 m² floor area <b>·</b> Brick masonry{" "}
                  <b>·</b> 1930 assumed
                </p>
              </div>
              <button
                onClick={() => setModal("method")}
                aria-label="View building assumptions"
              >
                <CircleHelp size={19} />
              </button>
            </div>
            <div className="metrics-heading">
              <span>
                {simulated
                  ? "YOUR SIMULATED IMPACT"
                  : "WHOLE-BUILDING BASELINE"}
              </span>
              <button onClick={() => setModal("method")}>
                View assumptions <ArrowUpRight size={13} />
              </button>
            </div>
            <div className="metrics">
              <div>
                <span>
                  <Wallet size={16} /> Annual energy cost
                </span>
                <strong>
                  {money(simulated ? result.after.bill : baseline.bill)}
                  <small>/yr</small>
                </strong>
                <p
                  className={
                    simulated
                      ? result.saving >= 0
                        ? "positive"
                        : "negative"
                      : ""
                  }
                >
                  {simulated
                    ? `${result.saving >= 0 ? "Save" : "Increase of"} ${money(Math.abs(result.saving))} / year`
                    : "Calculated from climate & condition"}
                </p>
              </div>
              <div>
                <span>
                  <Leaf size={16} /> Operational emissions
                </span>
                <strong>
                  {(simulated ? result.after.carbon : baseline.carbon).toFixed(
                    1,
                  )}
                  <small>tCO₂e/yr</small>
                </strong>
                <p
                  className={
                    simulated
                      ? result.carbonSaved >= 0
                        ? "positive"
                        : "negative"
                      : ""
                  }
                >
                  {simulated
                    ? `${result.carbonSaved.toFixed(1)} tCO₂e annual reduction`
                    : "Includes heating & electricity"}
                </p>
              </div>
              <div>
                <span>
                  <Zap size={16} /> Energy use intensity
                </span>
                <strong>
                  {Math.round(
                    (simulated ? result.after.energy : baseline.energy) / 960,
                  )}
                  <small>kWh/m²</small>
                </strong>
                <p className={simulated ? "positive" : ""}>
                  {simulated
                    ? `${result.energyPercent.toFixed(0)}% less energy use`
                    : "Annual site energy / floor area"}
                </p>
              </div>
            </div>
            {simulated && (
              <section className="comparison" aria-label="Upgrade comparison">
                <div className="comparison-heading">
                  <h3>Three paths forward.</h3>
                  <span>Same building. Different ambition.</span>
                </div>
                <div className="comparison-grid">
                  {policies.map((p) => {
                    const r = evaluate(
                      components,
                      settings,
                      makePlan(components, selected, p.id, settings),
                    );
                    return (
                      <button
                        key={p.id}
                        className={policy === p.id ? "active" : ""}
                        onClick={() => {
                          setPolicy(p.id);
                          setPreview(true);
                        }}
                      >
                        <span>
                          {p.tag}
                          {policy === p.id && <Check size={15} />}
                        </span>
                        <h4>{p.name}</h4>
                        <strong>{money(r.after.cost)}</strong>
                        <small>{money(r.saving)} annual bill savings</small>
                        <small>
                          {r.payback
                            ? `${r.payback.toFixed(1)} yr simple payback`
                            : "No bill-saving payback"}
                        </small>
                      </button>
                    );
                  })}
                </div>
                <p>
                  Costs are illustrative, before incentives and financing.
                  Performance is a simplified estimate.
                </p>
              </section>
            )}
          </section>
          <aside className="inspector">
            <div className="inspector-heading">
              <span className="eyebrow">RETROFIT INSPECTOR</span>
              <SlidersHorizontal size={17} />
            </div>
            <div className="inspector-title">
              <h2>
                {selected.length
                  ? `${selected.length} component${selected.length === 1 ? "" : "s"} selected`
                  : "Your next improvement"}
              </h2>
              <p>
                {selected.length
                  ? "Understand the condition. Find the opportunity."
                  : "Select a component in the model or the list."}
              </p>
            </div>
            {!selected.length ? (
              <div className="empty-inspector">
                <div>
                  <ScanLine size={37} strokeWidth={1} />
                </div>
                <h3>Start with a closer look.</h3>
                <p>
                  Your roof, windows, and systems each have a story. Select one
                  to discover its potential.
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    setFocused(true);
                    pickGroup("roof");
                  }}
                >
                  Inspect the roof <Layers3 size={16} />
                </button>
              </div>
            ) : (
              <>
                <div className="selected-pills">
                  {chosen.slice(0, 3).map((c) => (
                    <span key={c.id}>
                      {c.name}
                      <button
                        aria-label={`Remove ${c.name}`}
                        onClick={() => {
                          setSelected((s) => s.filter((id) => id !== c.id));
                          invalidate();
                        }}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  {chosen.length > 3 && <span>+{chosen.length - 3} more</span>}
                  <button
                    className="clear"
                    onClick={() => {
                      setSelected([]);
                      invalidate();
                    }}
                  >
                    Clear
                  </button>
                </div>
                <section className="condition-panel">
                  <div className="label-row">
                    <span>CURRENT CONDITION</span>
                    <span
                      className={`condition-badge ${avg < 45 ? "poor" : ""}`}
                    >
                      {avg < 45
                        ? "Needs attention"
                        : avg < 70
                          ? "Fair condition"
                          : "Good condition"}
                    </span>
                  </div>
                  <div className="condition-number">
                    <strong>
                      {avg}
                      <small>/100</small>
                    </strong>
                    <span>Assumed condition</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={avg}
                    aria-label="Component condition"
                    onChange={(e) =>
                      patch({ condition: Number(e.target.value) })
                    }
                  />
                  <div className="range-labels">
                    <span>Poor</span>
                    <span>Excellent</span>
                  </div>
                  <p>
                    {chosen.length === 1
                      ? specification(chosen[0].kind).existing
                      : `${chosen.length} components · ${new Set(chosen.map((c) => c.kind)).size} system types`}
                  </p>
                  <div className="age-row">
                    <span>Assumed age</span>
                    <label>
                      <input
                        type="number"
                        min="0"
                        max="200"
                        aria-label="Component age"
                        value={Math.round(
                          chosen.reduce((n, c) => n + c.age, 0) / chosen.length,
                        )}
                        onChange={(e) =>
                          patch({
                            age: Math.max(
                              0,
                              Math.min(200, Number(e.target.value)),
                            ),
                          })
                        }
                      />{" "}
                      years
                    </label>
                  </div>
                  <small className="age-note">
                    Age is recorded for planning; condition drives this
                    estimate.
                  </small>
                </section>
                <section className="strategy-panel">
                  <div className="label-row">
                    <span>YOUR UPGRADE STRATEGY</span>
                    <Sparkles size={15} />
                  </div>
                  <div className="strategy-options">
                    {policies.map((p) => (
                      <button
                        key={p.id}
                        className={policy === p.id ? "active" : ""}
                        onClick={() => {
                          setPolicy(p.id);
                          invalidate();
                        }}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                  <h3>{policies.find((p) => p.id === policy)!.tag}</h3>
                  <p>{policies.find((p) => p.id === policy)!.description}</p>
                  <div className="upgrade-list">
                    {[...new Set(chosen.map((c) => c.kind))].map((kind) => {
                      const items = chosen.filter((c) => c.kind === kind),
                        titles = [
                          ...new Set(
                            items.map((c) => option(c, policy, settings).title),
                          ),
                        ];
                      return (
                        <div key={kind}>
                          <span className="upgrade-check">
                            <Check size={13} />
                          </span>
                          <span>
                            {titles.join(" + ")}
                            <small>
                              {items.length > 1
                                ? `${items.length} selected components`
                                : "Installed cost assumption"}
                            </small>
                          </span>
                          <strong>
                            {money(
                              items.reduce(
                                (n, c) => n + option(c, policy, settings).cost,
                                0,
                              ),
                            )}
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                </section>
                <div className="investment">
                  <span>Estimated investment</span>
                  <strong>
                    {money(calculate(components, settings, plan).cost)}
                  </strong>
                  <small>Illustrative installed cost · before incentives</small>
                </div>
                {simulated && (
                  <div className="preview-control">
                    <span>Preview upgrades in 3D</span>
                    <button
                      role="switch"
                      aria-checked={preview}
                      aria-label="Preview upgrades in 3D"
                      className={preview ? "on" : ""}
                      onClick={() => setPreview(!preview)}
                    >
                      <span />
                    </button>
                  </div>
                )}
                <button
                  className="primary simulate"
                  onClick={() => {
                    setSimulated(true);
                    setPreview(true);
                    setMap(false);
                    setFocused(true);
                  }}
                >
                  <Sparkles size={17} />{" "}
                  {simulated ? "Recalculate scenario" : "Simulate upgrades"}
                </button>
                {simulated && (
                  <button className="save-scenario" onClick={save}>
                    <Bookmark size={15} /> Save this scenario
                  </button>
                )}
                <p className="simulation-note">
                  <ShieldCheck size={13} /> Transparent assumptions. No hidden
                  predictions.
                </p>
              </>
            )}
            <div className="inspector-tip">
              <Leaf size={19} />
              <div>
                <strong>Keep the structure. Improve the future.</strong>
                <p>Explore repairs first, then compare deeper upgrades.</p>
              </div>
            </div>
          </aside>
        </main>
        <footer className="app-footer">
          <span>
            <span /> All calculations run locally
          </span>
          <span>
            Concept model, not a building survey <b>·</b>{" "}
            <button onClick={() => setModal("method")}>
              Data & methodology
            </button>
          </span>
        </footer>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <section
            ref={dialogRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={
              modal === "climate"
                ? "Climate and energy assumptions"
                : modal === "maps"
                  ? "Google Maps setup"
                  : modal === "scenarios"
                    ? "Saved scenarios"
                    : "Simulation methodology"
            }
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              aria-label="Close dialog"
              onClick={() => setModal(null)}
            >
              <X size={20} />
            </button>
            {modal === "climate" && (
              <>
                <span className="eyebrow">CONTEXT MATTERS</span>
                <h2>Design for your climate.</h2>
                <p>
                  Explore how weather and energy prices change the case for an
                  upgrade. Presets are illustrative annual scenarios, not live
                  weather.
                </p>
                <label className="field">
                  Climate location
                  <select
                    aria-label="Climate location"
                    value={settings.climate}
                    onChange={(e) =>
                      patchSettings({ climate: e.target.value as Climate })
                    }
                  >
                    {Object.entries(climates).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Warming sensitivity <span>+{settings.warming}°C</span>
                  <input
                    aria-label="Warming sensitivity"
                    type="range"
                    min="0"
                    max="4"
                    step=".5"
                    value={settings.warming}
                    onChange={(e) =>
                      patchSettings({ warming: +e.target.value })
                    }
                  />
                </label>
                <div className="field-pair">
                  <label className="field">
                    Electricity ($/kWh)
                    <input
                      type="number"
                      min=".01"
                      step=".01"
                      value={settings.electricity}
                      onChange={(e) =>
                        patchSettings({
                          electricity: Math.max(0.01, +e.target.value),
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    Gas ($/kWh fuel)
                    <input
                      type="number"
                      min=".01"
                      step=".005"
                      value={settings.gas}
                      onChange={(e) =>
                        patchSettings({ gas: Math.max(0.01, +e.target.value) })
                      }
                    />
                  </label>
                </div>
                <label className="check-field">
                  <input
                    type="checkbox"
                    checked={settings.flood}
                    onChange={(e) => patchSettings({ flood: e.target.checked })}
                  />
                  <span>
                    Assume flood exposure
                    <small>
                      Prioritizes foundation protection; no flood loss
                      prediction.
                    </small>
                  </span>
                </label>
                <button className="primary" onClick={() => setModal(null)}>
                  Apply assumptions <Check size={16} />
                </button>
              </>
            )}
            {modal === "maps" && (
              <>
                <span className="eyebrow">THE REAL-WORLD CONTEXT</span>
                <h2>Connect Google 3D.</h2>
                <p>
                  Use a Google Maps demo key with the Maps JavaScript 3D
                  renderer. The original BlindSpotNYC direct tile renderer is
                  also available for keys with Map Tiles API access.
                </p>
                <label className="field">
                  Google Maps browser API key
                  <input
                    autoComplete="off"
                    type="password"
                    placeholder="Paste key when ready"
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                  />
                </label>
                <p className="callout">
                  Demo keys support <strong>Maps JavaScript 3D</strong>; direct
                  Map Tiles access requires a separately enabled, billed
                  project. Restrict the browser key to your app’s domain. The
                  pasted key stays in memory for this session. Alternatively,
                  set VITE_GOOGLE_MAPS_API_KEY in .env.local and restart.
                </p>
                <p>
                  Google tiles supply exterior imagery, not individual BIM
                  components. Clicking the map links a location to the editable
                  concept model; it does not infer the actual building’s
                  condition or internal systems.
                </p>
                <button
                  className="primary"
                  disabled={!keyDraft.trim() && !apiKey}
                  onClick={() => {
                    if (keyDraft.trim()) setApiKey(keyDraft.trim());
                    setKeyDraft("");
                    setModal(null);
                    setMap(true);
                  }}
                >
                  Connect map <MapPin size={16} />
                </button>
                <label className="field">
                  Map renderer
                  <select
                    aria-label="Map renderer"
                    value={googleRenderer}
                    onChange={(e) =>
                      setGoogleRenderer(e.target.value as GoogleRenderer)
                    }
                  >
                    <option value="javascript">
                      Maps JavaScript 3D — demo key supported
                    </option>
                    <option value="tiles">
                      Direct 3D Tiles — Map Tiles API required
                    </option>
                  </select>
                </label>
                <button
                  className="text-button"
                  onClick={() => {
                    setMap(false);
                    setModal(null);
                  }}
                >
                  Continue without a key
                </button>
              </>
            )}
            {modal === "method" && (
              <>
                <span className="eyebrow">OPEN BY DESIGN</span>
                <h2>Estimates you can inspect.</h2>
                <p>
                  This is a working concept simulator, not a calibrated energy
                  audit or cost quotation. Every number is derived from explicit
                  assumptions.
                </p>
                <div className="method-content">
                  <h3>Building & conditions</h3>
                  <p>
                    Procedural component model: 4 floors, 960 m², 240 m² roof,
                    750 m² net wall, 64 windows. Condition and age are editable
                    assumptions, not measured records. Boiler placement is
                    diagrammatic.
                  </p>
                  <h3>Energy model</h3>
                  <p>
                    Annual envelope load = Σ(area × U-value) × degree-days × 24
                    / 1,000. A fixed 110 W/K allowance represents infiltration;
                    cooling adds internal gains. Heating uses a 72% baseline gas
                    efficiency; cooling COP is 2.4. Baseline electric load is
                    12,000 kWh/year. Combined upgrades recalculate the building
                    once.
                  </p>
                  <h3>Climate & performance</h3>
                  <p>
                    Illustrative HDD/CDD: NYC 2,700/650; Chicago 3,400/550;
                    Miami 100/2,500 (°C-days). Each +1°C subtracts 170 HDD and
                    adds 145 CDD as sensitivity assumptions. Heat-pump COP is
                    3.0, or 2.6 in Chicago. Deep roof retrofits include assumed
                    18 kW PV producing 21,000 kWh/year (24,500 in Miami). No
                    hourly weather, daylight, moisture, structural, or CFD model
                    is included.
                  </p>
                  <h3>Carbon, money & ranking</h3>
                  <p>
                    Assumed factors: gas 0.181 kgCO₂e/kWh; electricity 0.23
                    kgCO₂e/kWh. Operational carbon only. Unit costs are
                    illustrative and increase with condition deterioration.
                    Essential selects the cheapest offered intervention; Climate
                    fit applies explicit condition/climate rules; Deep retrofit
                    selects higher-performance options. No claim of market-wide
                    optimization. Simple payback excludes financing,
                    maintenance, incentives, inflation, and embodied carbon.
                    Negative bill savings are possible.
                  </p>
                  <h3>Source provenance</h3>
                  <p>
                    Google photorealistic Tile3DLayer and key-scoped
                    fetch/gesture helpers adapted from{" "}
                    <a
                      href="https://github.com/7dracoder/BlindSpotNYC"
                      target="_blank"
                      rel="noreferrer"
                    >
                      BlindSpotNYC
                    </a>
                    . Its exterior maps do not supply component geometry or
                    conditions. The concept inspection geometry is newly
                    authored. Real-building analysis requires surveyed geometry,
                    materials, weather, and contractor pricing.
                  </p>
                </div>
                <button className="primary" onClick={() => setModal(null)}>
                  Back to the building <Box size={16} />
                </button>
              </>
            )}
            {modal === "scenarios" && (
              <>
                <span className="eyebrow">EXPLORE YOUR OPTIONS</span>
                <h2>Your saved scenarios.</h2>
                <p>
                  Saved locally on this device. Export a scenario to keep a
                  portable copy.
                </p>
                {saved.length ? (
                  saved.map((s, i) => (
                    <div className="saved-row" key={i}>
                      <Bookmark size={19} />
                      <div>
                        <strong>{s.name}</strong>
                        <small>
                          {s.date} · {climates[s.settings.climate].name}
                        </small>
                      </div>
                      <button
                        onClick={() => {
                          setComponents(s.components);
                          setSettings(s.settings);
                          setSelected(s.selected);
                          setPolicy(s.policy);
                          setSimulated(true);
                          setFocused(true);
                          setPreview(true);
                          setModal(null);
                          setMap(false);
                        }}
                      >
                        Open
                      </button>
                      <button
                        aria-label={`Delete scenario ${i + 1}`}
                        onClick={() => {
                          const next = saved.filter((_, j) => j !== i);
                          try {
                            localStorage.setItem(
                              "forma-scenarios",
                              JSON.stringify(next),
                            );
                            setSaved(next);
                          } catch {
                            notify("Could not update device storage");
                          }
                        }}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="scenario-empty">
                    <Bookmark size={35} />
                    <p>
                      Simulate an upgrade, then save it here to compare later.
                    </p>
                  </div>
                )}
                <button className="primary" onClick={() => setModal(null)}>
                  Return to workspace
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
