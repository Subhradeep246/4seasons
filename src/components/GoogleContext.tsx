import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { Mesh, MeshStandardMaterial } from "three";
import { createInspectionMesh, disposeInspection, geographicSurfaces, type InspectionState } from "../lib/inspectionMesh";
const GoogleTilesContext = lazy(() => import("./GoogleTilesContext"));
export type GoogleRenderer = "javascript" | "tiles";
type Props = {
  apiKey: string;
  renderer?: GoogleRenderer;
  target?: [number, number];
  onInspect: (lat: number, lng: number) => void;
  inspection: InspectionState | null;
  onComponent: (id: string, multi: boolean) => void;
  reset: number;
};
function JavaScriptMap({ apiKey, onInspect, target, inspection, onComponent, reset }: Props) {
  const frame = useRef<HTMLIFrameElement>(null),
    inspect = useRef(onInspect);
  inspect.current = onInspect;
  const targetRef = useRef(target);
  targetRef.current = target;
  const [status, setStatus] = useState("loading"),
    [error, setError] = useState("");
  const componentRef = useRef(onComponent);
  componentRef.current = onComponent;
  const inspectionRef = useRef(inspection);
  inspectionRef.current = inspection;
  const [modelData, setModelData] = useState<Record<string, unknown> | null>(null);
  const messageRef = useRef<Record<string, unknown> | null>(null);
  const shape = inspection?.model;
  const explode = inspection?.explode || false, thermal = inspection?.thermal || false;
  const plan = inspection?.plan;
  useEffect(() => {
    if (!shape) { setModelData(null); return; }
    let cancelled=false, url="";
    const timer=setTimeout(async()=>{
      const built=createInspectionMesh({model:shape,selected:[],explode,thermal,plan:plan || {}});
      try {
        // Keep glTF's standard Y-up axes. The SDK converts them to map axes.
        built.group.updateMatrixWorld(true);
        // The Maps SDK accepts core glTF only. Bake texture repeats into UVs
        // rather than exporting the unsupported KHR_texture_transform extension.
        built.group.traverse(object=>{
          if(!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial) || !object.material.map) return;
          const map=object.material.map, uv=object.geometry.getAttribute("uv");
          if(uv) for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*map.repeat.x,uv.getY(i)*map.repeat.y);
          map.repeat.set(1,1);
        });
        const binary=await new GLTFExporter().parseAsync(built.group,{binary:true});
        if(cancelled) return;
        url=URL.createObjectURL(new Blob([binary as ArrayBuffer],{type:"model/gltf-binary"}));
        setModelData({bin:shape.bin,src:url,lat:shape.center[1],lng:shape.center[0],height:shape.height,span:Math.max(shape.width,shape.depth,shape.height),surfaces:geographicSurfaces(shape,built.surfaces)});
      } catch {
        if(!cancelled) setError("The building overlay could not load. Switch to Building atlas to continue in the same map view.");
      } finally { disposeInspection(built.group); }
    },80);
    return ()=>{cancelled=true;clearTimeout(timer);if(url) URL.revokeObjectURL(url);};
  },[shape,explode,thermal,plan]);
  useEffect(()=>{
    const data=inspection && modelData?.bin===inspection.model.bin ? {...modelData,selected:inspection.selected,reset} : null;
    messageRef.current=data;
    frame.current?.contentWindow?.postMessage({channel:"forma-map",type:"inspection",data},window.location.origin);
  },[modelData,inspection,reset]);
  useEffect(() => {
    let hasLoaded = false;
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
        const firstLoad = !hasLoaded;
        hasLoaded = true;
        clearTimeout(timeout);
        setStatus("loaded");
        setError("");
        if (firstLoad) frame.current?.contentWindow?.postMessage({channel:"forma-map",type:"inspection",data:messageRef.current},window.location.origin);
        if (firstLoad && targetRef.current && !inspectionRef.current)
          frame.current?.contentWindow?.postMessage(
            {
              channel: "forma-map",
              type: "flyTo",
              lng: targetRef.current[0],
              lat: targetRef.current[1],
            },
            window.location.origin,
          );
      }
      if (data.type === "component" && typeof data.id === "string" && inspectionRef.current?.model.components.some(c=>c.id===data.id))
        componentRef.current(data.id,!!data.multi);
      if (data.type === "model-error") setError("Google could not display the building model. Use Building atlas for component inspection.");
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
  useEffect(() => {
    if (target && !inspectionRef.current)
      frame.current?.contentWindow?.postMessage(
        { channel: "forma-map", type: "flyTo", lng: target[0], lat: target[1] },
        window.location.origin,
      );
  }, [target]);
  return (
    <div className="google-context" data-map-status={status} data-inspection-bin={inspection?.model.bin || ""} data-model-status={inspection ? modelData?.bin===inspection.model.bin ? "ready" : "loading" : "none"}>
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
          {inspection ? "Building focus · Right-drag to orbit · Click a component" : "Google 3D · Drag to explore · Click a building to focus"}
        </div>
      )}
      {status === "loaded" && error && <div className="map-message">{error}</div>}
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
      <GoogleTilesContext {...props} />
    </Suspense>
  ) : (
    <JavaScriptMap key={props.apiKey} {...props} />
  );
}
