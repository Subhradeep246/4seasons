import { lazy, Suspense, useEffect, useRef, useState } from "react";
const GoogleTilesContext = lazy(() => import("./GoogleTilesContext"));
export type GoogleRenderer = "javascript" | "tiles";
type Props = {
  apiKey: string;
  renderer?: GoogleRenderer;
  onInspect: (lat: number, lng: number) => void;
};
function JavaScriptMap({ apiKey, onInspect }: Props) {
  const frame = useRef<HTMLIFrameElement>(null),
    inspect = useRef(onInspect);
  inspect.current = onInspect;
  const [status, setStatus] = useState("loading"),
    [error, setError] = useState("");
  useEffect(() => {
    setStatus("loading");
    setError("");
    const timeout = window.setTimeout(() => {
      setStatus("error");
      setError(
        "Google Maps is taking too long to load. Check the key's Maps JavaScript API access or try again.",
      );
    }, 45000);
    const receive = (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== frame.current?.contentWindow ||
        event.data?.channel !== "forma-map"
      )
        return;
      const data = event.data;
      if (data.type === "ready")
        frame.current?.contentWindow?.postMessage(
          { channel: "forma-map", type: "configure", apiKey },
          window.location.origin,
        );
      if (data.type === "loaded") {
        clearTimeout(timeout);
        setStatus("loaded");
        setError("");
      }
      if (data.type === "error") {
        clearTimeout(timeout);
        setStatus("error");
        setError(
          typeof data.message === "string"
            ? data.message
            : "Google Maps could not load.",
        );
      }
      if (
        data.type === "pick" &&
        Number.isFinite(data.lat) &&
        Number.isFinite(data.lng) &&
        Math.abs(data.lat) <= 90 &&
        Math.abs(data.lng) <= 180
      )
        inspect.current(data.lat, data.lng);
    };
    window.addEventListener("message", receive);
    const configure = () =>
      frame.current?.contentWindow?.postMessage(
        { channel: "forma-map", type: "configure", apiKey },
        window.location.origin,
      );
    const element = frame.current;
    element?.addEventListener("load", configure);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("message", receive);
      element?.removeEventListener("load", configure);
    };
  }, [apiKey]);
  return (
    <div className="google-context" data-map-status={status}>
      <iframe
        key={apiKey}
        ref={frame}
        src="/google-map.html"
        title="Google photorealistic 3D map"
        className="google-map-frame"
        allow="fullscreen"
      />
      {status !== "loaded" && (
        <div className="map-message">
          {error || "Loading Google photorealistic 3D map…"}
          {error && (
            <p>
              Open Map settings to update the key or switch to the architectural
              model.
            </p>
          )}
        </div>
      )}
      {status === "loaded" && (
        <div className="google-map-hint">
          Google 3D · Drag to explore · Click a building to inspect its
          footprint-matched model
        </div>
      )}
    </div>
  );
}
export default function GoogleContext(props: Props) {
  return props.renderer === "tiles" ? (
    <Suspense
      fallback={
        <div className="map-message">Loading direct tile renderer…</div>
      }
    >
      <GoogleTilesContext apiKey={props.apiKey} onInspect={props.onInspect} />
    </Suspense>
  ) : (
    <JavaScriptMap key={props.apiKey} {...props} />
  );
}
