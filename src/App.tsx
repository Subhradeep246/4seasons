import {
  Component as ReactComponent,
  Suspense,
  lazy,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Box,
  Layers3,
  MapPin,
  Search,
  X,
  ChevronDown,
  ChevronRight,
  ArrowUpRight,
  Settings2,
  Bookmark,
  Download,
  Check,
  MousePointer2,
  SquareStack,
  ThermometerSun,
  Wind,
  Sun,
  Leaf,
  Zap,
  Wallet,
  RotateCcw,
  Maximize2,
  Building2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Compass,
  Globe2,
} from "lucide-react";
import {
  createBuildingModel,
  findBuilding,
  loadAtlas,
  type BuildingModel,
  type Footprint,
} from "./lib/buildings";
import {
  calculate,
  climates,
  defaults,
  evaluate,
  groups,
  makePlan,
  money,
  option,
  specification,
  type Component,
  type Settings,
  type Climate,
  type Policy,
} from "./simulation";
import type { GoogleRenderer } from "./components/GoogleContext";
import { searchLocations, type SearchResult } from "./lib/locationSearch";
const AtlasMap = lazy(() => import("./components/AtlasMap"));
const GoogleContext = lazy(() => import("./components/GoogleContext"));
const EMPTY_PLAN = {};
type Saved = {
  appearance?: BuildingModel["material"];
  name: string;
  date: string;
  feature: Footprint;
  components: Component[];
  settings: Settings;
  selected: string[];
  policy: Policy;
};
const strategies: { id: Policy; name: string; tag: string }[] = [
  { id: "essential", name: "Essential", tag: "Lowest upfront cost" },
  { id: "balanced", name: "Climate fit", tag: "Condition + climate" },
  { id: "performance", name: "Deep retrofit", tag: "Higher efficiency" },
];
function readSaved(): Saved[] {
  try {
    const items = JSON.parse(
      localStorage.getItem("forma-scenarios-v2") || "[]",
    );
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}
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
        The renderer could not start. Enable hardware acceleration and reload.
        Your building selections and calculations remain available.
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function App() {
  const [model, setModel] = useState<BuildingModel | null>(null),
    [components, setComponents] = useState<Component[]>([]),
    [selected, setSelected] = useState<string[]>([]),
    [view, setView] = useState<"map" | "inspect">("map"),
    [mapMode, setMapMode] = useState<"atlas" | "google">(() =>
      import.meta.env.VITE_GOOGLE_MAPS_API_KEY ? "google" : "atlas",
    ),
    [flyTo, setFlyTo] = useState<[number, number]>(),
    [atlasCount, setAtlasCount] = useState(0),
    [multi, setMulti] = useState(false),
    [explode, setExplode] = useState(false),
    [thermal, setThermal] = useState(false),
    [reset, setReset] = useState(0),
    [settings, setSettings] = useState<Settings>(defaults),
    [policy, setPolicy] = useState<Policy>("balanced"),
    [simulated, setSimulated] = useState(false),
    [preview, setPreview] = useState(true),
    [modal, setModal] = useState<
      "maps" | "climate" | "method" | "scenarios" | null
    >(null),
    [apiKey, setApiKey] = useState(
      import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    ),
    [keyDraft, setKeyDraft] = useState(""),
    [renderer, setRenderer] = useState<GoogleRenderer>("javascript"),
    [query, setQuery] = useState(""),
    [results, setResults] = useState<SearchResult[]>([]),
    [searching, setSearching] = useState(false),
    [searchOpen, setSearchOpen] = useState(false),
    [searchError, setSearchError] = useState(""),
    [activeResult, setActiveResult] = useState(0),
    [searchKick, setSearchKick] = useState(0),
    [saved, setSaved] = useState<Saved[]>(readSaved),
    [toast, setToast] = useState(""),
    [mobilePanel, setMobilePanel] = useState<"building" | "retrofit" | null>(
      "building",
    );
  const request = useRef(0),
    notifyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    dialog = useRef<HTMLElement>(null),
    submitQuery = useRef<string | null>(null),
    searchInput = useRef<HTMLInputElement>(null);
  const chosen = components.filter((c) => selected.includes(c.id)),
    plan = useMemo(
      () => makePlan(components, selected, policy, settings),
      [components, selected, policy, settings],
    ),
    impact = useMemo(
      () => evaluate(components, settings, simulated ? plan : {}),
      [components, settings, simulated, plan],
    ),
    avg = chosen.length
      ? Math.round(chosen.reduce((n, c) => n + c.condition, 0) / chosen.length)
      : 0;
  const inspection = useMemo(() => view === "inspect" && model ? {
    model, selected, explode, thermal, plan: simulated && preview ? plan : EMPTY_PLAN,
  } : null, [view, model, selected, explode, thermal, simulated, preview, plan]);
  function notify(text: string) {
    clearTimeout(notifyTimer.current);
    setToast(text);
    notifyTimer.current = setTimeout(() => setToast(""), 4500);
  }
  function invalidate() {
    setSimulated(false);
  }
  function selectBuilding(feature: Footprint, name?: string) {
    request.current++;
    const next = createBuildingModel(feature, name);
    setModel(next);
    setComponents(next.components);
    setSelected([]);
    setFlyTo(next.center);
    setView("inspect");
    setExplode(false);
    setThermal(false);
    setSimulated(false);
    setReset((r) => r + 1);
    setMobilePanel("building");
    setQuery("");
    setResults([]);
    setSearchOpen(false);
  }
  async function selectAt(
    lat: number,
    lng: number,
    bin?: string,
    name?: string,
  ) {
    const token = ++request.current;
    try {
      const data = await loadAtlas();
      if (token !== request.current) return;
      const found = findBuilding(data, lng, lat, bin);
      if (found) selectBuilding(found, name);
      else
        notify(
          "Click directly on a Manhattan building roof. No footprint was found at this point.",
        );
    } catch {
      notify("NYC building geometry could not load. Please retry.");
    }
  }
  async function example() {
    try {
      const data = await loadAtlas();
      const building =
        data.features.find((f) => String(f.properties.bin) === "1033197") ||
        findBuilding(data, -73.9857, 40.7484) ||
        data.features.find((f) => f.properties.h > 70 && f.properties.h < 130);
      if (building)
        selectBuilding(
          building,
          String(building.properties.bin) === "1033197"
            ? "The Belnord · 225 W 86th St"
            : undefined,
        );
    } catch {
      notify("Building geometry could not load. Please retry.");
    }
  }
  async function chooseLocation(result: SearchResult) {
    setSearchOpen(false);
    submitQuery.current = null;
    setResults([]);
    setQuery("");
    const token = ++request.current;
    try {
      const data = await loadAtlas();
      if (token !== request.current) return;
      const found = findBuilding(
        data,
        result.coordinates[0],
        result.coordinates[1],
        result.bin,
      );
      if (found) {
        selectBuilding(found, result.label);
        return;
      }
      setFlyTo(result.coordinates);
      setView("map");
      setModel(null);
      setComponents([]);
      setSelected([]);
      setSimulated(false);
      notify(
        `${result.label} located. Building inspection is available for the atlas footprints.`,
      );
    } catch {
      notify("Building data could not load. Please retry.");
    }
  }
  function submitSearch() {
    if (query.trim().length < 2) {
      setSearchOpen(true);
      return;
    }
    setSearchOpen(true);
    if (results.length && !searching && !searchError) {
      void chooseLocation(results[activeResult] || results[0]);
      return;
    }
    submitQuery.current = query.trim();
    setSearchKick((v) => v + 1);
  }
  function pick(id: string, modifier = false) {
    invalidate();
    setSelected((s) =>
      multi || modifier
        ? s.includes(id)
          ? s.filter((v) => v !== id)
          : [...s, id]
        : s.length === 1 && s[0] === id
          ? []
          : [id],
    );
    setMobilePanel("retrofit");
  }
  function groupPick(kind: Component["kind"]) {
    const ids = components.filter((c) => c.kind === kind).map((c) => c.id);
    invalidate();
    setSelected((s) =>
      ids.every((id) => s.includes(id))
        ? s.filter((id) => !ids.includes(id))
        : multi
          ? [...new Set([...s, ...ids])]
          : ids,
    );
    setMobilePanel("retrofit");
  }
  function patchComponent(value: Partial<Component>) {
    invalidate();
    setComponents((list) =>
      list.map((c) => (selected.includes(c.id) ? { ...c, ...value } : c)),
    );
  }
  function patchSettings(value: Partial<Settings>) {
    invalidate();
    setSettings((s) => ({ ...s, ...value }));
  }
  function exportReport() {
    if (!model) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            project: "4seasons building retrofit",
            building: {
              name: model.name,
              appearance: model.material,
              bin: model.bin,
              feature: model.feature,
              heightM: model.height,
              footprintAreaM2: model.area,
              estimatedFloors: model.floors,
            },
            geometrySource:
              "NYC DOITT footprints via The Skyline Project snapshot",
            assumptions:
              "Floor count, openings, materials and conditions are inferred/editable; not surveyed. No detailed BIM or roof setback data.",
            settings,
            components,
            selected,
            policy,
            upgrades: simulated ? plan : {},
            results: impact,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `4seasons-${model.bin}-retrofit.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Building scenario exported");
  }
  function saveScenario() {
    if (!model) return;
    const item: Saved = {
      appearance: model.material,
      name: model.name,
      date: new Date().toLocaleString(),
      feature: model.feature,
      components,
      settings,
      selected,
      policy,
    };
    const next = [item, ...saved].slice(0, 12);
    try {
      localStorage.setItem("forma-scenarios-v2", JSON.stringify(next));
      setSaved(next);
      notify("Scenario saved on this device");
    } catch {
      notify("Device storage is unavailable. Use Export instead.");
    }
  }
  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      setSearching(false);
      setSearchError("");
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    setSearchError("");
    const timer = setTimeout(
      async () => {
        try {
          const matches = await searchLocations(query, controller.signal);
          if (!controller.signal.aborted) {
            setResults(matches);
            setActiveResult(0);
            if (submitQuery.current === query.trim() && matches.length) {
              submitQuery.current = null;
              void chooseLocation(matches[0]);
            }
          }
        } catch {
          if (!controller.signal.aborted) {
            setResults([]);
            setSearchError("Location search could not connect. Please retry.");
          }
        } finally {
          if (!controller.signal.aborted) setSearching(false);
        }
      },
      submitQuery.current === query.trim() ? 0 : 300,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, searchKick]);
  useEffect(() => {
    if (!modal) return;
    const prev = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLElement>("button")?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModal(null);
      if (event.key === "Tab") {
        const items = [
          ...(dialog.current?.querySelectorAll<HTMLElement>(
            "button:not([disabled]),input,select,a[href]",
          ) || []),
        ].filter((n) => n.getClientRects().length);
        if (event.shiftKey && document.activeElement === items[0]) {
          event.preventDefault();
          items.at(-1)?.focus();
        } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
          event.preventDefault();
          items[0]?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", key);
      prev?.focus();
    };
  }, [modal]);
  const icon = (kind: string) =>
    kind === "roof"
      ? Layers3
      : kind === "wall"
        ? Box
        : kind === "window"
          ? SquareStack
          : kind === "heating"
            ? ThermometerSun
            : kind === "cooling"
              ? Wind
              : kind === "foundation"
                ? ShieldCheck
                : Building2;
  return (
    <div
      className={`atlas-app ${view === "inspect" ? "is-inspecting" : ""}`}
      data-mobile-panel={mobilePanel || "none"}
    >
      <div
        className={`map-layer ${mapMode === "google" ? "map-concealed" : ""}`}
      >
        <SceneBoundary>
          <Suspense
            fallback={<div className="map-loading">Preparing the city…</div>}
          >
            <AtlasMap
              active={mapMode === "atlas"}
              onSelect={selectBuilding}
              selectedBin={mapMode === "atlas" ? model?.bin : undefined}
              flyTo={mapMode === "atlas" ? flyTo : undefined}
              onReady={setAtlasCount}
              inspection={mapMode === "atlas" ? inspection : null}
              onComponent={pick}
              reset={reset}
            />
          </Suspense>
        </SceneBoundary>
      </div>
      {apiKey && (
        <div
          className={`map-layer google-layer ${mapMode !== "google" ? "map-concealed" : ""}`}
          inert={mapMode !== "google"}
          aria-hidden={mapMode !== "google"}
        >
          <Suspense
            fallback={<div className="map-loading">Connecting Google 3D…</div>}
          >
            <GoogleContext
              apiKey={apiKey}
              target={flyTo}
              renderer={renderer}
              onInspect={(lat, lng) => selectAt(lat, lng)}
              inspection={inspection}
              onComponent={pick}
              reset={reset}
            />
          </Suspense>
        </div>
      )}
      {view === "inspect" && model && (
        <div
          className="inspection-stage"
          data-building-bin={model.bin}
          data-building-height={model.height.toFixed(2)}
          data-building-edges={model.edges.length}
        />
      )}
      <div className="map-vignette" />
      <header className="floating-header">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setView("map");
          }}
        >
          <Box size={28} strokeWidth={1.4} />
          <span>
            4seasons<span className="brand-period">.</span>
            <small>THE RETROFIT ATLAS</small>
          </span>
        </a>
        <form
          className="address-search glass"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            submitSearch();
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget))
              setSearchOpen(false);
          }}
        >
          <button
            type="submit"
            className="search-submit"
            aria-label="Search locations"
            title="Search"
          >
            <Search size={18} />
          </button>
          <input
            ref={searchInput}
            aria-label="Search NYC address"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={searchOpen && !!query}
            aria-controls="location-results"
            aria-activedescendant={
              results[activeResult]
                ? `location-result-${activeResult}`
                : undefined
            }
            autoComplete="off"
            placeholder="Find a New York address or landmark…"
            value={query}
            onChange={(e) => {
              submitQuery.current = null;
              setQuery(e.target.value);
              setResults([]);
              setActiveResult(0);
              setSearchError("");
              setSearching(e.target.value.trim().length >= 2);
              setSearchOpen(true);
            }}
            onFocus={() => setSearchOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSearchOpen(true);
                setActiveResult((i) =>
                  results.length ? (i + 1) % results.length : 0,
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveResult((i) =>
                  results.length
                    ? (i - 1 + results.length) % results.length
                    : 0,
                );
              } else if (e.key === "Escape") {
                e.preventDefault();
                setSearchOpen(false);
                submitQuery.current = null;
              }
            }}
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                setResults([]);
                setSearchError("");
                submitQuery.current = null;
                searchInput.current?.focus();
              }}
            >
              <X size={16} />
            </button>
          ) : (
            <kbd>NYC</kbd>
          )}
          {searchOpen && !!query.trim() && (
            <div className="search-results glass">
              {query.trim().length < 2 ? (
                <p>Type at least 2 characters to search NYC locations.</p>
              ) : searching ? (
                <p role="status">Searching NYC locations…</p>
              ) : searchError ? (
                <div className="search-feedback">
                  <p role="alert">{searchError}</p>
                  <button
                    type="button"
                    onClick={() => setSearchKick((v) => v + 1)}
                  >
                    Retry search
                  </button>
                </div>
              ) : results.length ? (
                <div
                  role="listbox"
                  id="location-results"
                  aria-label="Address results"
                >
                  {results.map((r, i) => (
                    <button
                      type="button"
                      role="option"
                      id={`location-result-${i}`}
                      aria-selected={activeResult === i}
                      className={activeResult === i ? "active" : ""}
                      key={i}
                      onMouseEnter={() => setActiveResult(i)}
                      onClick={() => void chooseLocation(r)}
                    >
                      <MapPin size={16} />
                      <span>{r.label}</span>
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </div>
              ) : (
                <p role="status">
                  No matching NYC locations. Try a street address or a more
                  complete landmark name.
                </p>
              )}
            </div>
          )}
        </form>
        <nav className="header-actions glass">
          <button
            aria-label="Saved scenarios"
            onClick={() => setModal("scenarios")}
          >
            <Bookmark size={17} />
            <span>Scenarios</span>
            <small>{saved.length}</small>
          </button>
          <button
            aria-label="Export scenario"
            disabled={!model}
            onClick={exportReport}
          >
            <Download size={17} />
          </button>
          <button aria-label="Map settings" onClick={() => setModal("maps")}>
            <Settings2 size={18} />
          </button>
        </nav>
      </header>
      <div className="mode-bar glass">
        <button
          className={mapMode === "atlas" ? "active" : ""}
          onClick={() => {
            setMapMode("atlas");
          }}
        >
          <Layers3 size={15} /> Building atlas
        </button>
        <button
          className={mapMode === "google" ? "active" : ""}
          onClick={() => {
            if (apiKey) {
              setMapMode("google");
            } else setModal("maps");
          }}
        >
          <Globe2 size={15} /> Google 3D
        </button>
        {view === "inspect" && (
          <button
            className="model-mode active"
            onClick={() => setView("inspect")}
          >
            <Box size={15} /> Building focus
          </button>
        )}
      </div>
      <div className="map-status glass">
        <span className="status-dot" />
        <span>
          {view === "inspect"
            ? "BUILDING FOCUSED IN 3D MAP"
            : mapMode === "google"
              ? "GOOGLE PHOTOREALISTIC 3D"
              : `${atlasCount ? atlasCount.toLocaleString() : "44,503"} NYC BUILDINGS`}
        </span>
      </div>
      {!model && (
        <section className="welcome-panel glass">
          <span className="eyebrow">THE FUTURE IS ALREADY BUILT</span>
          <h1>
            New York,
            <br />
            <em>reconsidered.</em>
          </h1>
          <p>
            A city of possibilities. Choose a building to understand what it
            is—and explore what it could become.
          </p>
          <button className="primary" onClick={example}>
            <Building2 size={17} /> Explore an example
          </button>
          <div className="welcome-hint">
            <MousePointer2 size={15} />
            <span>Click any building to begin</span>
          </div>
          <div className="era-legend">
            <span>BUILDING AGE</span>
            <div>
              <i />
              <i />
              <i />
              <i />
            </div>
            <p>
              <span>Pre-war</span>
              <span>Contemporary</span>
            </p>
          </div>
        </section>
      )}
      {model && (
        <aside className="building-panel glass">
          <div className="panel-eyebrow">
            <span className="eyebrow">
              {view === "inspect" ? "BUILDING INSPECTION" : "SELECTED BUILDING"}
            </span>
            <button
              aria-label="Close building"
              onClick={() => {
                setModel(null);
                setComponents([]);
                setSelected([]);
                setView("map");
                setSimulated(false);
              }}
            >
              <X size={17} />
            </button>
          </div>
          <h1>{model.name}</h1>
          <p className="building-coordinate">
            <MapPin size={13} />
            {model.center[1].toFixed(5)}, {model.center[0].toFixed(5)}
          </p>
          <div className="building-facts">
            <div>
              <span>RECORDED YEAR</span>
              <strong>{model.year || "Unknown"}</strong>
            </div>
            <div>
              <span>HEIGHT</span>
              <strong>
                {model.height.toFixed(1)}
                <small> m</small>
              </strong>
            </div>
            <div>
              <span>FOOTPRINT</span>
              <strong>
                {Math.round(model.area).toLocaleString()}
                <small> m²</small>
              </strong>
            </div>
            <div>
              <span>BIN</span>
              <strong>{model.bin}</strong>
            </div>
          </div>
          <div className="geometry-proof">
            <ShieldCheck size={16} />
            <span>
              NYC footprint + recorded height
              <small>Facade openings & materials inferred</small>
            </span>
          </div>
          <button
            className="back-map"
            onClick={() => setView(view === "inspect" ? "map" : "inspect")}
          >
            {view === "inspect" ? <Compass size={16} /> : <Box size={16} />}{" "}
            {view === "inspect"
              ? "Exit building focus"
              : "Focus building components"}
          </button>
          {view === "inspect" && (
            <label className="appearance-control">
              Assumed facade appearance
              <select
                aria-label="Facade appearance"
                value={model.material}
                onChange={(e) =>
                  setModel({
                    ...model,
                    material: e.target.value as BuildingModel["material"],
                  })
                }
              >
                <option value="masonry">Brick masonry</option>
                <option value="stone">Stone / concrete</option>
                <option value="glass">Glass & metal</option>
              </select>
              <small>Visualization only · not a surveyed material</small>
            </label>
          )}
          {view === "inspect" && (
            <>
              <div className="section-heading">
                <span>COMPONENTS</span>
                <small>{components.length}</small>
              </div>
              <div className="selection-mode">
                <button
                  className={!multi ? "active" : ""}
                  onClick={() => setMulti(false)}
                >
                  <MousePointer2 size={13} /> Single
                </button>
                <button
                  className={multi ? "active" : ""}
                  onClick={() => setMulti(true)}
                >
                  <SquareStack size={13} /> Multi-select
                </button>
              </div>
              <div className="component-groups">
                {groups.map((g) => {
                  const subset = components.filter((c) => c.kind === g.kind),
                    count = subset.filter((c) =>
                      selected.includes(c.id),
                    ).length,
                    Icon = icon(g.kind);
                  return (
                    <button
                      key={g.kind}
                      className={`component-group ${count ? "active" : ""}`}
                      aria-label={`Select ${g.name}`}
                      aria-pressed={count === subset.length && !!count}
                      onClick={() => groupPick(g.kind)}
                    >
                      <Icon size={17} />
                      <span>
                        {g.name}
                        <small>
                          {g.kind === "roof"
                            ? `${Math.round(model.area)} m² · recorded outline`
                            : g.kind === "wall"
                              ? `${model.edges.length} facade segments`
                              : g.kind === "window"
                                ? `${model.windows.length} inferred units`
                                : g.kind === "foundation"
                                  ? "Footprint perimeter"
                                  : "Assumed system specification"}
                        </small>
                      </span>
                      <span className="component-count">
                        {count || subset.length}
                      </span>
                      <span className={`checkbox ${count ? "checked" : ""}`}>
                        {!!count && <Check size={11} />}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                className="select-whole"
                onClick={() => {
                  invalidate();
                  setSelected(
                    selected.length === components.length
                      ? []
                      : components.map((c) => c.id),
                  );
                  setMobilePanel("retrofit");
                }}
              >
                <SquareStack size={14} />
                {selected.length === components.length
                  ? "Clear selection"
                  : "Select whole building"}
              </button>
            </>
          )}
        </aside>
      )}
      {view === "inspect" && model && (
        <aside className="retrofit-panel glass">
          <div className="panel-eyebrow">
            <span className="eyebrow">RETROFIT STUDIO</span>
            <SlidersHorizontal size={17} />
          </div>
          <h2>
            {chosen.length
              ? `${chosen.length} component${chosen.length === 1 ? "" : "s"} selected`
              : "Look closer."}
          </h2>
          <p className="panel-subtitle">
            {chosen.length
              ? "Explore the next chapter of this building."
              : "Select a surface in the model or a component group."}
          </p>
          {!chosen.length ? (
            <div className="empty-inspector">
              <Box size={42} strokeWidth={1} />
              <h3>
                Real outline.
                <br />
                New possibilities.
              </h3>
              <p>
                The massing follows your selected building. Click its roof,
                facade, windows, entry, or systems to compare an upgrade.
              </p>
              <button className="primary" onClick={() => groupPick("roof")}>
                <Layers3 size={16} /> Inspect the roof
              </button>
            </div>
          ) : (
            <>
              <div className="selected-tags">
                {chosen.slice(0, 2).map((c) => (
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
                {chosen.length > 2 && <span>+{chosen.length - 2} more</span>}
                <button
                  className="clear-link"
                  onClick={() => {
                    setSelected([]);
                    invalidate();
                  }}
                >
                  Clear
                </button>
              </div>
              <section className="condition-block">
                <div className="label-row">
                  <label htmlFor="condition">CONDITION ASSUMPTION</label>
                  <span className={avg < 45 ? "attention" : "fair"}>
                    {avg < 45 ? "Needs attention" : avg < 70 ? "Fair" : "Good"}
                  </span>
                </div>
                <div className="condition-value">
                  <strong>
                    {avg}
                    <small>/100</small>
                  </strong>
                  <span>Editable · not surveyed</span>
                </div>
                <input
                  id="condition"
                  aria-label="Component condition"
                  type="range"
                  min="0"
                  max="100"
                  value={avg}
                  onChange={(e) =>
                    patchComponent({ condition: +e.target.value })
                  }
                />
                <div className="range-labels">
                  <span>Poor</span>
                  <span>Excellent</span>
                </div>
                <p>
                  {chosen.length === 1
                    ? specification(chosen[0].kind).existing
                    : `${chosen.length} selected components across ${new Set(chosen.map((c) => c.kind)).size} systems`}
                </p>
              </section>
              <section className="strategy-block">
                <div className="label-row">
                  <span>UPGRADE STRATEGY</span>
                  <Sparkles size={14} />
                </div>
                <div className="strategy-tabs">
                  {strategies.map((s) => (
                    <button
                      key={s.id}
                      className={s.id === policy ? "active" : ""}
                      onClick={() => {
                        setPolicy(s.id);
                        invalidate();
                      }}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
                <h3>{strategies.find((s) => s.id === policy)!.tag}</h3>
                <div className="upgrade-list">
                  {[...new Set(chosen.map((c) => c.kind))].map((kind) => {
                    const list = chosen.filter((c) => c.kind === kind),
                      titles = [
                        ...new Set(
                          list.map((c) => option(c, policy, settings).title),
                        ),
                      ];
                    return (
                      <div key={kind}>
                        <span className="upgrade-check">
                          <Check size={12} />
                        </span>
                        <span>
                          {titles.join(" + ")}
                          <small>
                            {list.length} component
                            {list.length !== 1 ? "s" : ""} · indicative
                            installed cost
                          </small>
                        </span>
                        <strong>
                          {money(
                            list.reduce(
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
                <small>Illustrative estimate · before incentives</small>
              </div>
              <button
                className="primary simulate-button"
                onClick={() => {
                  setSimulated(true);
                  setPreview(true);
                  setMobilePanel("retrofit");
                }}
              >
                <Sparkles size={17} />
                {simulated ? "Recalculate scenario" : "Simulate upgrades"}
              </button>
              {simulated && (
                <>
                  <div className="preview-row">
                    <span>Preview upgrades</span>
                    <button
                      role="switch"
                      aria-label="Preview upgrades"
                      aria-checked={preview}
                      className={`switch ${preview ? "on" : ""}`}
                      onClick={() => setPreview(!preview)}
                    >
                      <span />
                    </button>
                  </div>
                  <button className="save-button" onClick={saveScenario}>
                    <Bookmark size={15} /> Save scenario
                  </button>
                  <div
                    className="compact-comparison"
                    aria-label="Upgrade comparison"
                  >
                    {strategies.map((s) => {
                      const r = evaluate(
                        components,
                        settings,
                        makePlan(components, selected, s.id, settings),
                      );
                      return (
                        <button
                          key={s.id}
                          className={policy === s.id ? "active" : ""}
                          onClick={() => setPolicy(s.id)}
                        >
                          <span>{s.name}</span>
                          <strong>{money(r.after.cost)}</strong>
                          <small>
                            {r.payback
                              ? `${r.payback.toFixed(1)} yr payback`
                              : "No energy payback"}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              <p className="estimate-note">
                <ShieldCheck size={12} /> Geometry from public records.
                Performance from assumptions.
              </p>
            </>
          )}
        </aside>
      )}
      {view === "inspect" && (
        <div className="scene-tools glass">
          <button
            aria-label="Reset camera"
            title="Reset camera"
            onClick={() => setReset((r) => r + 1)}
          >
            <RotateCcw size={18} />
          </button>
          <button
            aria-label="Exploded view"
            title="Expand envelope"
            aria-pressed={explode}
            className={explode ? "active" : ""}
            onClick={() => setExplode(!explode)}
          >
            <Layers3 size={18} />
          </button>
          <button
            aria-label="Heat loss visualization"
            title="Illustrative heat loss"
            aria-pressed={thermal}
            className={thermal ? "active" : ""}
            onClick={() => setThermal(!thermal)}
          >
            <ThermometerSun size={18} />
          </button>
          <button
            aria-label="Exit building focus"
            title="Exit building focus"
            onClick={() => setView("map")}
          >
            <Maximize2 size={18} />
          </button>
          <span>DRAG TO PAN · RIGHT-DRAG TO ORBIT · SCROLL TO ZOOM</span>
        </div>
      )}
      {model && (
        <section className="impact-bar glass" aria-label="Building performance">
          <div className="impact-label">
            <Leaf size={19} />
            <span>
              {simulated ? "SIMULATED IMPACT" : "BUILDING BASELINE"}
              <small>
                {simulated
                  ? `${impact.energyPercent.toFixed(0)}% less site energy`
                  : "Assumption-based annual estimate"}
              </small>
            </span>
          </div>
          <div>
            <span>
              <Wallet size={13} /> Annual energy cost
            </span>
            <strong>
              {money(impact.after.bill)}
              <small>/yr</small>
            </strong>
            {simulated && (
              <p className={impact.saving < 0 ? "negative" : ""}>
                {impact.saving < 0 ? "Increase" : "Save"}{" "}
                {money(Math.abs(impact.saving))}/yr
              </p>
            )}
          </div>
          <div>
            <span>
              <Leaf size={13} /> Emissions
            </span>
            <strong>
              {impact.after.carbon.toFixed(1)}
              <small> tCO₂e/yr</small>
            </strong>
            {simulated && (
              <p>{impact.carbonSaved.toFixed(1)} t annual reduction</p>
            )}
          </div>
          <div>
            <span>
              <Zap size={13} /> Energy intensity
            </span>
            <strong>
              {Math.round(impact.after.energy / model.floorArea)}
              <small> kWh/m²</small>
            </strong>
            {simulated && (
              <p>
                {impact.payback
                  ? `${impact.payback.toFixed(1)} year simple payback`
                  : "No bill-saving payback"}
              </p>
            )}
          </div>
        </section>
      )}
      <div className="climate-pill glass">
        <button onClick={() => setModal("climate")}>
          <Sun size={17} />
          <span>
            {climates[settings.climate].name}
            <small>
              {settings.warming
                ? `+${settings.warming}°C sensitivity`
                : "Climate scenario"}
            </small>
          </span>
          <ChevronDown size={14} />
        </button>
      </div>
      <button className="method-link glass" onClick={() => setModal("method")}>
        Sources & assumptions <ArrowUpRight size={13} />
      </button>
      {model && view === "inspect" && (
        <nav className="mobile-dock glass">
          <button
            className={mobilePanel === "building" ? "active" : ""}
            onClick={() =>
              setMobilePanel(mobilePanel === "building" ? null : "building")
            }
          >
            <Layers3 size={16} />
            Components
          </button>
          <button
            className={mobilePanel === "retrofit" ? "active" : ""}
            onClick={() =>
              setMobilePanel(mobilePanel === "retrofit" ? null : "retrofit")
            }
          >
            <SlidersHorizontal size={16} />
            Retrofit
          </button>
          <button onClick={() => setView("map")}>
            <Compass size={16} />
            Map
          </button>
        </nav>
      )}
      {toast && (
        <div className="toast glass" role="status">
          <Check size={16} />
          {toast}
        </div>
      )}
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <section
            className="modal glass"
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-label={
              modal === "maps"
                ? "Google Maps setup"
                : modal === "climate"
                  ? "Climate assumptions"
                  : modal === "scenarios"
                    ? "Saved scenarios"
                    : "Sources and methodology"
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
            {modal === "maps" && (
              <>
                <span className="eyebrow">REAL-WORLD CONTEXT</span>
                <h2>Choose your perspective.</h2>
                <p>
                  The building atlas works without a key. Google’s
                  photorealistic view uses Maps JavaScript 3D, compatible with
                  Maps demo keys.
                </p>
                <label className="field">
                  Google Maps browser API key
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder={
                      apiKey
                        ? "Configured · paste to replace"
                        : "Paste your browser key"
                    }
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                  />
                </label>
                <label className="field">
                  Map renderer
                  <select
                    aria-label="Map renderer"
                    value={renderer}
                    onChange={(e) =>
                      setRenderer(e.target.value as GoogleRenderer)
                    }
                  >
                    <option value="javascript">
                      Maps JavaScript 3D · demo key supported
                    </option>
                    <option value="tiles">
                      Direct tiles · Map Tiles API required
                    </option>
                  </select>
                </label>
                <p className="callout">
                  Pasted keys stay in memory for this session. Google imagery
                  provides exterior context; the inspection model uses NYC
                  footprint geometry and recorded height, with inferred facade
                  details.
                </p>
                <button
                  className="primary"
                  disabled={!apiKey && !keyDraft.trim()}
                  onClick={() => {
                    if (keyDraft.trim()) setApiKey(keyDraft.trim());
                    setKeyDraft("");
                    setMapMode("google");
                    setView("map");
                    setModal(null);
                  }}
                >
                  <Globe2 size={17} /> Connect Google 3D
                </button>
                <button
                  className="text-button"
                  onClick={() => {
                    setMapMode("atlas");
                    setView("map");
                    setModal(null);
                  }}
                >
                  Use the building atlas
                </button>
              </>
            )}
            {modal === "climate" && (
              <>
                <span className="eyebrow">CLIMATE & COST</span>
                <h2>Design for the conditions.</h2>
                <p>
                  Compare weather and tariff sensitivities. Climate presets are
                  illustrative annual degree-day values, not live weather.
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
                    {Object.entries(climates).map(([k, c]) => (
                      <option value={k} key={k}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Warming sensitivity <span>+{settings.warming}°C</span>
                  <input
                    type="range"
                    aria-label="Warming sensitivity"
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
                      Prioritizes resilience; does not predict flood losses.
                    </small>
                  </span>
                </label>
                <button className="primary" onClick={() => setModal(null)}>
                  Apply assumptions <Check size={16} />
                </button>
              </>
            )}
            {modal === "method" && (
              <>
                <span className="eyebrow">KNOW WHAT YOU ARE SEEING</span>
                <h2>
                  Real geometry.
                  <br />
                  Transparent assumptions.
                </h2>
                <div className="method-content">
                  <h3>City and building geometry</h3>
                  <p>
                    The atlas uses the same 44,503-feature NYC footprint
                    snapshot as{" "}
                    <a
                      href="https://the-skyline-project.vercel.app/nyc.html"
                      target="_blank"
                      rel="noreferrer"
                    >
                      The Skyline Project
                    </a>
                    , derived from{" "}
                    <a
                      href="https://data.cityofnewyork.us/d/5zhs-2jue"
                      target="_blank"
                      rel="noreferrer"
                    >
                      NYC DOITT Building Footprints
                    </a>
                    . Heights are converted from feet to meters. The selected
                    footprint (with a 1.5 m click-alignment tolerance),
                    orientation, courtyard holes and recorded roof height drive
                    the inspection mesh. The snapshot has rounded coordinates
                    and may be outdated.
                  </p>
                  <h3>What is inferred</h3>
                  <p>
                    Facade appearance is inferred from recorded year and height,
                    and can be adjusted; floors are estimated at 3.3 m each.
                    Window positions, system types, condition, roof equipment
                    and entrance locations are illustrative—not photographed or
                    surveyed. Detailed roof setbacks are unavailable. Windows on
                    very tall buildings are sampled to keep selection
                    responsive. A photorealistic Google map does not provide
                    component-level BIM.
                  </p>
                  <h3>Energy and money</h3>
                  <p>
                    Combined envelope load = Σ(area × U-value) × annual
                    degree-days × 24 / 1,000. Floor area scales internal gains,
                    infiltration and plant costs; roof area scales assumed PV.
                    Heating starts with a 72% gas efficiency; cooling COP is
                    2.4. Deep retrofits assume heat-pump COP 3.0 (2.6 Chicago).
                    Gas/electric carbon factors are 0.181/0.23 kgCO₂e/kWh.
                    Operational carbon only.
                  </p>
                  <p>
                    Unit prices, condition and climate presets are assumptions.
                    Essential selects the cheapest offered intervention; Climate
                    fit follows condition/exposure rules; Deep retrofit selects
                    higher-performance options. Payback excludes incentives,
                    financing, maintenance and embodied carbon. No structural,
                    moisture, CFD, hourly weather or engineering validation is
                    performed.
                  </p>
                  <h3>Maps and attribution</h3>
                  <p>
                    MapLibre with OpenStreetMap base tiles. Google Maps
                    JavaScript provides optional photorealistic 3D. Direct
                    tile-loading helpers retain attribution to{" "}
                    <a
                      href="https://github.com/7dracoder/BlindSpotNYC"
                      target="_blank"
                      rel="noreferrer"
                    >
                      BlindSpotNYC
                    </a>
                    . Google and base-map attribution remain visible.
                  </p>
                </div>
                <button className="primary" onClick={() => setModal(null)}>
                  Return to the atlas
                </button>
              </>
            )}
            {modal === "scenarios" && (
              <>
                <span className="eyebrow">EXPLORE YOUR OPTIONS</span>
                <h2>Saved scenarios.</h2>
                <p>
                  Stored on this device, including the selected building’s
                  footprint and your assumptions.
                </p>
                {saved.length ? (
                  saved.map((s, i) => (
                    <div className="saved-row" key={i}>
                      <Building2 size={18} />
                      <div>
                        <strong>{s.name}</strong>
                        <small>{s.date}</small>
                      </div>
                      <button
                        onClick={() => {
                          const m = createBuildingModel(s.feature, s.name);
                          if (s.appearance) m.material = s.appearance;
                          setModel(m);
                          setComponents(s.components);
                          setSelected(s.selected);
                          setSettings(s.settings);
                          setPolicy(s.policy);
                          setSimulated(true);
                          setPreview(true);
                          setView("inspect");
                          setFlyTo(m.center);
                          setModal(null);
                          setMobilePanel("retrofit");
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
                              "forma-scenarios-v2",
                              JSON.stringify(next),
                            );
                            setSaved(next);
                          } catch {
                            notify("Could not update device storage");
                          }
                        }}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="scenario-empty">
                    <Bookmark size={35} />
                    <p>
                      Choose a building, simulate an upgrade, then save a
                      scenario.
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
