import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import {
  OrbitControls,
  Environment,
  Lightformer,
  ContactShadows,
} from "@react-three/drei";
import * as THREE from "three";
import type { BuildingModel, Edge } from "../lib/buildings";
import type { Plan } from "../simulation";
type Props = {
  model: BuildingModel;
  selected: string[];
  onSelect: (id: string, multi: boolean) => void;
  explode: boolean;
  thermal: boolean;
  plan: Plan;
  reset: number;
};
function masonryTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#786e63";
  ctx.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < 32; y++)
    for (let x = -1; x < 9; x++) {
      const v = 90 + Math.abs((x * 37 + y * 19) % 32);
      ctx.fillStyle = `rgb(${v + 20},${v + 4},${v - 10})`;
      ctx.fillRect(x * 128 + (y % 2) * 64 + 2, y * 32 + 2, 124, 28);
      for (let k = 0; k < 8; k++) {
        ctx.fillStyle = `rgba(20,14,10,${0.03 + k * 0.004})`;
        ctx.fillRect(
          x * 128 + (y % 2) * 64 + ((k * 31 + y * 7) % 120),
          y * 32 + ((k * 7) % 27),
          4,
          2,
        );
      }
    }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function shapeOf(polygon: [number, number][][]) {
  const shape = new THREE.Shape(
    polygon[0].map(([x, z]) => new THREE.Vector2(x, -z)),
  );
  for (const hole of polygon.slice(1))
    shape.holes.push(
      new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z))),
    );
  return shape;
}
function Wall({
  edge,
  texture,
  ...p
}: Props & { edge: Edge; texture: THREE.Texture }) {
  const [hover, setHover] = useState(false),
    active = p.selected.includes(edge.id),
    upgraded = !!p.plan[edge.id],
    gap = p.explode ? Math.min(p.model.width, p.model.depth) * 0.14 : 0;
  const map = useMemo(() => {
    const t = texture.clone();
    t.repeat.set(edge.length / 4, p.model.height / 4);
    return t;
  }, [texture, edge, p.model.height]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh
      castShadow
      receiveShadow
      position={[
        (edge.a[0] + edge.b[0]) / 2 + edge.normal[0] * gap,
        p.model.height / 2,
        (edge.a[1] + edge.b[1]) / 2 + edge.normal[1] * gap,
      ]}
      rotation={[0, edge.angle, 0]}
      onClick={(e) => {
        e.stopPropagation();
        p.onSelect(edge.id, e.shiftKey || e.ctrlKey || e.metaKey);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
      }}
      onPointerOut={() => setHover(false)}
    >
      <boxGeometry args={[edge.length, p.model.height, 0.18]} />
      <meshStandardMaterial
        map={
          p.model.material === "masonry" && !p.thermal && !upgraded
            ? map
            : undefined
        }
        bumpMap={p.model.material === "masonry" ? map : undefined}
        bumpScale={0.035}
        color={
          p.thermal
            ? "#be7045"
            : active
              ? "#bda470"
              : hover
                ? "#b3a48a"
                : upgraded
                  ? "#c1c3b7"
                  : p.model.material === "glass"
                    ? "#425762"
                    : "#afa292"
        }
        roughness={p.model.material === "glass" ? 0.28 : 0.9}
        metalness={p.model.material === "glass" ? 0.6 : 0.03}
        emissive={active ? "#926020" : "#000000"}
        emissiveIntensity={active ? 0.25 : 0}
      />
    </mesh>
  );
}
function Windows(p: Props) {
  const glass = useRef<THREE.InstancedMesh>(null),
    trim = useRef<THREE.InstancedMesh>(null),
    [hover, setHover] = useState(-1);
  useEffect(() => {
    const dummy = new THREE.Object3D(),
      color = new THREE.Color(),
      gap = p.explode ? Math.min(p.model.width, p.model.depth) * 0.14 : 0;
    for (let i = 0; i < p.model.windows.length; i++) {
      const w = p.model.windows[i];
      dummy.position.set(w.x + w.normal[0] * gap, w.y, w.z + w.normal[1] * gap);
      dummy.rotation.set(0, w.angle, 0);
      dummy.scale.set(w.width, w.height, 0.13);
      dummy.updateMatrix();
      glass.current?.setMatrixAt(i, dummy.matrix);
      const active = p.selected.includes(w.id);
      color.set(
        p.thermal
          ? "#d17950"
          : active
            ? "#ecc47b"
            : hover === i
              ? "#a9b7af"
              : p.plan[w.id]
                ? "#789783"
                : "#273f49",
      );
      glass.current?.setColorAt(i, color);
      dummy.position.x -= w.normal[0] * 0.035;
      dummy.position.z -= w.normal[1] * 0.035;
      dummy.scale.set(w.width + 0.11, w.height + 0.11, 0.1);
      dummy.updateMatrix();
      trim.current?.setMatrixAt(i, dummy.matrix);
    }
    if (glass.current) {
      glass.current.instanceMatrix.needsUpdate = true;
      if (glass.current.instanceColor)
        glass.current.instanceColor.needsUpdate = true;
      glass.current.computeBoundingSphere();
    }
    if (trim.current) {
      trim.current.instanceMatrix.needsUpdate = true;
      trim.current.computeBoundingSphere();
    }
  }, [p.model, p.selected, p.explode, p.plan, p.thermal, hover]);
  return (
    <>
      <instancedMesh
        ref={trim}
        args={[undefined, undefined, p.model.windows.length]}
        castShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color={p.model.material === "glass" ? "#5b6364" : "#968c79"}
          roughness={0.55}
          metalness={0.5}
        />
      </instancedMesh>
      <instancedMesh
        ref={glass}
        args={[undefined, undefined, p.model.windows.length]}
        onPointerMove={(e) => {
          e.stopPropagation();
          setHover(e.instanceId ?? -1);
        }}
        onPointerOut={() => setHover(-1)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.instanceId !== undefined)
            p.onSelect(
              p.model.windows[e.instanceId].id,
              e.shiftKey || e.ctrlKey || e.metaKey,
            );
        }}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial
          metalness={0.55}
          roughness={0.16}
          clearcoat={1}
          clearcoatRoughness={0.05}
          envMapIntensity={1.5}
        />
      </instancedMesh>
    </>
  );
}
function Model(p: Props) {
  const texture = useMemo(masonryTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const shapes = useMemo(() => p.model.polygons.map(shapeOf), [p.model]);
  const gap = p.explode ? Math.min(p.model.height * 0.12, 12) : 0;
  const select = (id: string) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    p.onSelect(id, e.shiftKey || e.ctrlKey || e.metaKey);
  };
  const longest = p.model.edges
    .filter((e) => !e.courtyard)
    .sort((a, b) => b.length - a.length)[0];
  return (
    <group>
      {shapes.map((shape, i) => (
        <group key={i}>
          <mesh
            position={[0, 0.12, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
            onClick={select("foundation")}
          >
            <extrudeGeometry
              args={[shape, { depth: 0.3, bevelEnabled: false }]}
            />
            <meshStandardMaterial
              color={p.selected.includes("foundation") ? "#d6ac67" : "#696c66"}
              roughness={0.96}
            />
          </mesh>
          <mesh
            position={[0, p.model.height + gap, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            castShadow
            receiveShadow
            onClick={select("roof")}
          >
            <extrudeGeometry
              args={[shape, { depth: 0.2, bevelEnabled: false }]}
            />
            <meshStandardMaterial
              color={
                p.thermal
                  ? "#75979c"
                  : p.selected.includes("roof")
                    ? "#c6a36a"
                    : p.plan.roof
                      ? "#8c9a89"
                      : "#555952"
              }
              roughness={0.95}
            />
          </mesh>
        </group>
      ))}
      {p.model.edges.map((edge) => (
        <Wall key={edge.id} {...p} edge={edge} texture={texture} />
      ))}
      <Windows {...p} />
      {p.model.edges.map((e) => (
        <mesh
          key={`parapet-${e.id}`}
          position={[
            (e.a[0] + e.b[0]) / 2,
            p.model.height + gap + 0.26,
            (e.a[1] + e.b[1]) / 2,
          ]}
          rotation={[0, e.angle, 0]}
          castShadow
          onClick={select("roof")}
        >
          <boxGeometry args={[e.length, 0.4, 0.22]} />
          <meshStandardMaterial color="#aaa294" roughness={0.87} />
        </mesh>
      ))}
      {longest && (
        <mesh
          position={[
            (longest.a[0] + longest.b[0]) / 2 + longest.normal[0] * 0.19,
            1.3,
            (longest.a[1] + longest.b[1]) / 2 + longest.normal[1] * 0.19,
          ]}
          rotation={[0, longest.angle, 0]}
          onClick={select("door-0")}
        >
          <boxGeometry args={[1.7, 2.6, 0.2]} />
          <meshStandardMaterial
            color={p.selected.includes("door-0") ? "#d6ae6b" : "#273a3d"}
            metalness={0.45}
            roughness={0.25}
          />
        </mesh>
      )}
      {["heating", "cooling"].map((id, i) => (
        <mesh
          key={id}
          position={[
            p.model.roofAnchor[0] + (i - 0.5) * 3.5,
            p.explode && id === "heating" ? 2 : p.model.height + gap + 0.6,
            p.model.roofAnchor[1],
          ]}
          castShadow
          onClick={select(id)}
        >
          <boxGeometry
            args={[
              Math.max(1.2, Math.min(3, p.model.width * 0.08)),
              1.1,
              Math.max(1.2, Math.min(3, p.model.depth * 0.08)),
            ]}
          />
          <meshStandardMaterial
            color={p.selected.includes(id) ? "#d6ae6b" : "#7e8580"}
            roughness={0.6}
            metalness={0.6}
          />
        </mesh>
      ))}
      {p.plan.roof === 2 && shapes.length > 0 && (
        <group
          position={[
            p.model.roofAnchor[0],
            p.model.height + gap + 0.55,
            p.model.roofAnchor[1],
          ]}
        >
          {Array.from({ length: 6 }, (_, i) => (
            <mesh
              key={i}
              position={[((i % 3) - 1) * 2, 0, Math.floor(i / 3) * 1.4]}
              rotation={[-0.12, 0, 0]}
              onClick={select("roof")}
            >
              <boxGeometry args={[1.8, 0.08, 1.15]} />
              <meshPhysicalMaterial
                color="#142733"
                metalness={0.7}
                roughness={0.12}
              />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}
function Camera({ model, reset }: { model: BuildingModel; reset: number }) {
  const controls = useRef<any>(null),
    destination = useRef(new THREE.Vector3()),
    moving = useRef(true);
  const target = useMemo(
    () => [0, model.height * 0.44, 0] as [number, number, number],
    [model],
  );
  useEffect(() => {
    const radius = Math.max(model.height, model.width, model.depth);
    destination.current.set(
      radius * 1.05,
      model.height * 0.8 + radius * 0.35,
      radius * 1.35,
    );
    moving.current = true;
  }, [model, reset]);
  useFrame(({ camera }, dt) => {
    if (moving.current) {
      camera.position.lerp(destination.current, 1 - Math.exp(-dt * 5));
      if (camera.position.distanceTo(destination.current) < 0.05)
        moving.current = false;
      controls.current?.update();
    }
  });
  return (
    <OrbitControls
      ref={controls}
      target={target}
      minDistance={Math.max(4, model.height * 0.2)}
      maxDistance={Math.max(model.height, model.width, model.depth) * 7}
      maxPolarAngle={Math.PI / 2.02}
      onStart={() => (moving.current = false)}
      enableDamping
    />
  );
}
export default function BuildingScene(p: Props) {
  const size = Math.max(p.model.height, p.model.width, p.model.depth);
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{
        position: [size, size, size * 1.4],
        fov: 40,
        near: 0.1,
        far: size * 30,
      }}
      gl={{
        alpha: true,
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.2,
      }}
    >
      <ambientLight intensity={0.65} />
      <hemisphereLight args={["#d4e3ee", "#394035", 1.5]} />
      <directionalLight
        position={[-size, 2 * size, size]}
        intensity={3.2}
        color="#ffe0ad"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-size * 1.8}
        shadow-camera-right={size * 1.8}
        shadow-camera-top={size * 1.8}
        shadow-camera-bottom={-size * 1.8}
        shadow-camera-far={size * 7}
        shadow-bias={-0.0002}
      />
      <directionalLight
        position={[size, size, -size]}
        intensity={1.5}
        color="#c0dcf4"
      />
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={3}
          color="#eff7ff"
          scale={[25, 50, 1]}
          position={[-40, 30, 30]}
          rotation={[0, Math.PI / 3, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2}
          color="#ffd8aa"
          scale={[30, 50, 1]}
          position={[40, 30, -20]}
          rotation={[0, -Math.PI / 3, 0]}
        />
      </Environment>
      <Model {...p} />
      <ContactShadows
        position={[0, -0.05, 0]}
        opacity={0.55}
        scale={size * 3}
        blur={2.5}
        far={size * 1.4}
        frames={1}
      />
      <Camera model={p.model} reset={p.reset} />
    </Canvas>
  );
}
