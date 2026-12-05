// Adapted from BlindSpotNYC's GoogleMap.tsx. Only the Google tile foundation is retained.
import { useEffect, useRef, useState } from "react";
import { Deck, MapView } from "@deck.gl/core";
import { Tile3DLayer } from "@deck.gl/geo-layers";
import { Tiles3DLoader } from "@loaders.gl/3d-tiles";
import { createGoogleTileFetch } from "../lib/googleTiles";
import { attachMapZoomGuard } from "../lib/mapGestures";
export default function GoogleContext({
  apiKey,
  onInspect,
}: {
  apiKey: string;
  onInspect: (lat: number, lng: number) => void;
}) {
  const parent = useRef<HTMLDivElement>(null),
    [error, setError] = useState(""),
    [credits, setCredits] = useState(""),
    [loaded, setLoaded] = useState(false);
  const inspect = useRef(onInspect);
  inspect.current = onInspect;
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
    };
  }, [apiKey]);
  return (
    <div className="google-context">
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
