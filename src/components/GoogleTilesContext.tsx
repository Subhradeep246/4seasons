// Adapted from BlindSpotNYC's GoogleMap.tsx. Only the Google tile foundation is retained.
import { useEffect, useRef, useState } from "react";
import { Deck, MapView, FlyToInterpolator } from "@deck.gl/core";
import { PolygonLayer } from "@deck.gl/layers";
import { Tile3DLayer } from "@deck.gl/geo-layers";
import { Tiles3DLoader } from "@loaders.gl/3d-tiles";
import { createGoogleTileFetch } from "../lib/googleTiles";
import { attachMapZoomGuard } from "../lib/mapGestures";
import { createInspectionMesh, disposeInspection, geographicSurfaces, type InspectionState } from "../lib/inspectionMesh";
export default function GoogleContext({
  apiKey,
  onInspect,
  inspection,
  onComponent,
  target,
  reset,
}: {
  apiKey: string;
  onInspect: (lat: number, lng: number) => void;
  inspection: InspectionState | null;
  onComponent: (id: string, multi: boolean) => void;
  target?: [number, number];
  reset: number;
}) {
  const parent = useRef<HTMLDivElement>(null),
    [error, setError] = useState(""),
    [credits, setCredits] = useState(""),
    [loaded, setLoaded] = useState(false);
  const inspect = useRef(onInspect);
  inspect.current = onInspect;
  const deckRef = useRef<Deck<MapView> | null>(null);
  const componentRef = useRef(onComponent);
  componentRef.current = onComponent;
  useEffect(() => {
    if (!apiKey || !parent.current) return;
    let deck: Deck<MapView> | undefined,
      dead = false;
    const fail = (reason: string) => {
      if (!dead) setError(reason);
    };
    const googleFetch = createGoogleTileFetch(
      apiKey,
      window.location.origin,
      false,
      fail,
    );
    const timeout = window.setTimeout(
      () =>
        fail(
          "Google tiles did not load. Check Map Tiles API access and key restrictions.",
        ),
      30000,
    );
    try {
      deck = new Deck({
        parent: parent.current,
        views: new MapView({ repeat: false }),
        width: parent.current.clientWidth,
        height: parent.current.clientHeight,
        initialViewState: {
          latitude: 40.787,
          longitude: -73.9754,
          zoom: 17,
          pitch: 55,
          bearing: -25,
        },
        controller: true,
        getCursor: () => "grab",
        onClick: (info) => {
          const [lng, lat] = info.coordinate ?? [];
          if (lat != null && lng != null) inspect.current(lat, lng);
        },
        onError: () =>
          fail(
            "Unable to render Google 3D tiles. Check the key and browser WebGL support.",
          ),
        layers: [
          new Tile3DLayer({
            id: "google-3d",
            data: "https://tile.googleapis.com/v1/3dtiles/root.json",
            loader: Tiles3DLoader,
            loadOptions: {
              fetch: googleFetch,
              tileset: {
                maximumScreenSpaceError: 12,
                maximumMemoryUsage: 512,
                onTraversalComplete: (
                  tiles: {
                    content?: { gltf?: { asset?: { copyright?: string } } };
                  }[],
                ) => {
                  if (!dead)
                    setCredits(
                      [
                        ...new Set(
                          tiles.flatMap(
                            (t) =>
                              t.content?.gltf?.asset?.copyright?.split(";") ??
                              [],
                          ),
                        ),
                      ].join("; "),
                    );
                  return tiles;
                },
              },
            },
            onTileLoad: () => {
              window.clearTimeout(timeout);
              if (!dead) {
                setLoaded(true);
                setError("");
              }
            },
            onTileError: (_tile, url, message) => {
              if (/401|403|429/i.test(`${url} ${message}`))
                fail(
                  "Google Maps access denied or quota exceeded. Update the API key.",
                );
            },
          }),
        ],
      });
      deckRef.current = deck;
    } catch {
      fail("Google 3D requires a WebGL-capable browser.");
    }
    const resize = new ResizeObserver(() => {
      if (parent.current)
        deck?.setProps({
          width: parent.current.clientWidth,
          height: parent.current.clientHeight,
        });
    });
    resize.observe(parent.current);
    const detach = attachMapZoomGuard(parent.current);
    return () => {
      dead = true;
      clearTimeout(timeout);
      detach();
      resize.disconnect();
      deck?.finalize();
      deckRef.current = null;
    };
  }, [apiKey]);
  useEffect(() => {
    const deck=deckRef.current;
    if(!deck) return;
    const base=(deck.props.layers as any[])[0];
    if(!inspection) {deck.setProps({layers:[base]});return;}
    const built=createInspectionMesh(inspection);
    const surfaces=geographicSurfaces(inspection.model,built.surfaces);
    disposeInspection(built.group);
    const selected=new Set(inspection.selected);
    deck.setProps({layers:[base,new PolygonLayer<(typeof surfaces)[number]>({
      id:'focused-building-components',data:surfaces,pickable:true,stroked:true,filled:true,
      getPolygon:(s)=>[s.path.map(p=>[p.lng,p.lat,p.altitude+.4]),...(s.innerPaths||[]).map(r=>r.map(p=>[p.lng,p.lat,p.altitude+.4]))],
      getFillColor:(s)=>selected.has(s.id)?[236,196,123,235]:s.id.startsWith('window-')?[39,63,73,255]:inspection.thermal?[190,112,69,255]:[155,143,121,255],
      getLineColor:(s)=>selected.has(s.id)?[255,224,168,255]:[80,85,77,150],
      getLineWidth:(s)=>selected.has(s.id)?1.5:.2,lineWidthUnits:'pixels',
      onClick:(info,event)=>{if(info.object){componentRef.current(info.object.id,!!(event.srcEvent as MouseEvent)?.shiftKey);return true;}return false;},
    })]});
  },[inspection,apiKey]);
  const focusedBin=inspection?.model.bin;
  useEffect(()=>{
    const deck=deckRef.current,model=inspection?.model;
    if(!deck || (!model&&!target)) return;
    const center=model?.center || target!;
    const size=model?Math.max(model.width,model.depth,model.height*.8):0;
    const zoom=model?Math.max(14,Math.min(20,Math.log2(40075016.686*Math.cos(center[1]*Math.PI/180)*Math.min(Math.max(280,innerWidth-700),innerHeight*.6)/(512*size*.9)))):17;
    deck.setProps({initialViewState:{longitude:center[0],latitude:center[1],zoom,pitch:62,bearing:-25,transitionInterpolator:new FlyToInterpolator(),transitionDuration:1400}});
  },[focusedBin,target,reset,apiKey]);
  return (
    <div className="google-context" data-inspection-bin={focusedBin || ""}>
      <div ref={parent} className="google-surface" />
      {!loaded && !error && (
        <div className="map-message">
          Loading Google photorealistic 3D tiles…
        </div>
      )}
      {error && (
        <div className="map-message">
          {error}
          <p>You can continue in the key-free architectural model.</p>
        </div>
      )}
      <div className="google-attribution">
        <strong>Google Maps</strong>
        <span>{credits}</span>
        <a
          href="https://www.google.com/help/terms_maps/"
          target="_blank"
          rel="noreferrer"
        >
          Map terms
        </a>
      </div>
    </div>
  );
}
