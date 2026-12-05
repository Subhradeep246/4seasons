import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls, ContactShadows, Grid, Html } from "@react-three/drei";
import * as THREE from "three";
import type { Plan } from "../simulation";
type Props = {
  focused: boolean;
  selected: string[];
  onSelect: (id: string, multi: boolean) => void;
  onFocus: () => void;
  explode: boolean;
  thermal: boolean;
  plan: Plan;
  reset: number;
  zoom: number;
};
function brickTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ada092";
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 32; y++)
    for (let x = -1; x < 9; x++) {
      const tone = 148 + ((x * 13 + y * 29) % 35);
      ctx.fillStyle = `rgb(${tone + 18},${tone + 4},${tone - 11})`;
      ctx.fillRect(x * 64 + (y % 2) * 32 + 1, y * 16 + 1, 62, 14);
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function Part({
  id,
  position,
  size,
  color = "#aa9b87",
  children,
  texture,
  ...props
}: Props & {
  id: string;
  position: [number, number, number];
  size: [number, number, number];
  color?: string;
  children?: React.ReactNode;
  texture?: THREE.Texture;
}) {
  const [hover, setHover] = useState(false);
  const active = props.selected.includes(id),
    upgraded = !!props.plan[id];
  const tint = active
    ? "#a4d95e"
    : hover
      ? "#c7ddad"
      : props.thermal
        ? id.startsWith("window")
          ? "#e77c4f"
          : id.startsWith("wall")
            ? "#d8b878"
            : "#74a9b3"
        : upgraded
          ? "#d8e3c1"
          : color;
  return (
    <group position={position}>
      <mesh
        castShadow
        receiveShadow
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = "auto";
        }}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (!props.focused) props.onFocus();
          else props.onSelect(id, e.shiftKey || e.ctrlKey || e.metaKey);
        }}
      >
        <boxGeometry args={size} />
        <meshStandardMaterial
          color={tint}
          map={!active && !props.thermal ? texture : undefined}
          roughness={id.startsWith("window") ? 0.18 : 0.83}
          metalness={id.startsWith("window") ? 0.45 : 0.06}
          emissive={active ? "#4d791c" : "#000000"}
          emissiveIntensity={active ? 0.25 : 0}
        />
        {active && (
          <lineSegments>
            <edgesGeometry args={[new THREE.BoxGeometry(...size)]} />
            <lineBasicMaterial color="#ddff8e" />
          </lineSegments>
        )}
      </mesh>
      {children}
    </group>
  );
}
function Building(props: Props) {
  const tex = useMemo(brickTexture, []);
  useEffect(() => () => tex.dispose(), [tex]);
  const p = props;
  const gap = p.explode ? 2.1 : 0;
  return (
    <group position={[0, 0, 0]}>
      <Part
        {...p}
        id="foundation"
        position={[0, 0.3, 0]}
        size={[10.5, 0.6, 8.5]}
        color="#a9aaa0"
      />
      <Part
        {...p}
        id="wall-0"
        position={[0, 7, 4 + gap]}
        size={[10, 13, 0.42]}
        texture={tex}
      />
      <Part
        {...p}
        id="wall-1"
        position={[0, 7, -4 - gap]}
        size={[10, 13, 0.42]}
        texture={tex}
      />
      <Part
        {...p}
        id="wall-2"
        position={[5 + gap, 7, 0]}
        size={[0.42, 13, 8]}
        texture={tex}
      />
      <Part
        {...p}
        id="wall-3"
        position={[-5 - gap, 7, 0]}
        size={[0.42, 13, 8]}
        texture={tex}
      />
      {/* Structural core and floor plates remain visible when the envelope is expanded. */}
      {Array.from({ length: 5 }, (_, f) => (
        <mesh
          key={`floor${f}`}
          position={[0, 0.7 + f * 3.1, 0]}
          receiveShadow
          castShadow
        >
          <boxGeometry args={[10.25, 0.18, 8.25]} />
          <meshStandardMaterial color="#d5d1c6" roughness={0.9} />
        </mesh>
      ))}
      {Array.from({ length: 64 }, (_, i) => {
        const side = Math.floor(i / 16),
          col = i % 4,
          row = Math.floor((i % 16) / 4),
          x = -3.55 + col * 2.35,
          y = 2.25 + row * 3.1;
        const pos: [number, number, number] =
          side === 0
            ? [x, y, 4.27 + gap]
            : side === 1
              ? [x, y, -4.27 - gap]
              : side === 2
                ? [5.27 + gap, y, -2.8 + col * 1.85]
                : [-5.27 - gap, y, -2.8 + col * 1.85];
        return (
          <group key={i}>
            <Part
              {...p}
              id={`window-${i}`}
              position={pos}
              size={side < 2 ? [1.2, 1.85, 0.12] : [0.12, 1.85, 1.15]}
              color="#486269"
            />
            <mesh position={pos}>
              <boxGeometry
                args={side < 2 ? [1.32, 1.98, 0.08] : [0.08, 1.98, 1.28]}
              />
              <meshStandardMaterial color="#d2c8b6" wireframe />
            </mesh>
            <mesh position={[pos[0], y - 0.98, pos[2]]} castShadow>
              <boxGeometry
                args={side < 2 ? [1.52, 0.12, 0.35] : [0.35, 0.12, 1.48]}
              />
              <meshStandardMaterial color="#ded7c8" />
            </mesh>
          </group>
        );
      })}
      <Part
        {...p}
        id="roof"
        position={[0, 13.65 + (p.explode ? 3 : 0), 0]}
        size={[10.55, 0.35, 8.55]}
        color={p.plan.roof ? "#ccd7bd" : "#c5c6b8"}
      >
        {[-4.1, 4.1].map((z) => (
          <mesh key={z} position={[0, 0.24, z]} castShadow>
            <boxGeometry args={[10.6, 0.45, 0.22]} />
            <meshStandardMaterial color="#d8d4c8" />
          </mesh>
        ))}
        {[-5.15, 5.15].map((x) => (
          <mesh key={x} position={[x, 0.24, 0]} castShadow>
            <boxGeometry args={[0.22, 0.45, 8.25]} />
            <meshStandardMaterial color="#d8d4c8" />
          </mesh>
        ))}
        {p.plan.roof === 2 &&
          Array.from({ length: 8 }, (_, i) => (
            <mesh
              key={i}
              position={[-3 + (i % 4) * 1.9, 0.5, 1 + Math.floor(i / 4) * 1.7]}
              rotation={[-0.18, 0, 0]}
              castShadow
            >
              <boxGeometry args={[1.65, 0.12, 1.35]} />
              <meshStandardMaterial
                color="#273e55"
                metalness={0.6}
                roughness={0.15}
              />
            </mesh>
          ))}
      </Part>
      <Part
        {...p}
        id="cooling"
        position={[2, 14.35 + (p.explode ? 4 : 0), -1.8]}
        size={[2.4, 1.1, 1.8]}
        color="#85928d"
      >
        <mesh position={[0, 0.56, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.55, 0.55, 0.04, 28]} />
          <meshStandardMaterial color="#3f4c49" />
        </mesh>
      </Part>
      <Part
        {...p}
        id="heating"
        position={[-2.5, p.explode ? 2.5 : 14.4, -1.8]}
        size={[1.8, 1.3, 1.6]}
        color={p.plan.heating === 2 ? "#afc9a3" : "#90978f"}
      >
        <mesh position={[0, 0.7, 0]}>
          <cylinderGeometry args={[0.18, 0.18, 0.7, 16]} />
          <meshStandardMaterial color="#666d65" />
        </mesh>
      </Part>
      <Part
        {...p}
        id="door-0"
        position={[0, 1.4, 4.35 + gap]}
        size={[1.3, 2.2, 0.18]}
        color="#384b43"
      />
      <Part
        {...p}
        id="door-1"
        position={[0, 1.4, -4.35 - gap]}
        size={[1.3, 2.2, 0.18]}
        color="#384b43"
      />
      <mesh position={[0, 0.75, 4.8 + gap]} receiveShadow>
        <boxGeometry args={[2.3, 0.12, 1]} />
        <meshStandardMaterial color="#d0cdc2" />
      </mesh>
      {!p.focused && (
        <Html position={[0, 16, 0]} center>
          <button className="scene-pin" onClick={p.onFocus}>
            <span className="pin-dot" /> Explore this building <span>＋</span>
          </button>
        </Html>
      )}
    </group>
  );
}
function Context({ focused }: { focused: boolean }) {
  return (
    <group visible={!focused}>
      {Array.from({ length: 14 }, (_, i) => {
        const x = i < 7 ? -19 : 19,
          z = -30 + (i % 7) * 10,
          h = 5 + ((i * 7) % 11);
        return (
          <group key={i} position={[x, 0, z]}>
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[9, h, 7.4]} />
              <meshStandardMaterial
                color={i % 2 ? "#d4d5cd" : "#c5c9be"}
                roughness={0.92}
              />
            </mesh>
            <mesh position={[0, h + 0.1, 0]}>
              <boxGeometry args={[9.3, 0.25, 7.7]} />
              <meshStandardMaterial color="#e2e3da" />
            </mesh>
          </group>
        );
      })}
      <mesh position={[0, -0.08, 0]} receiveShadow>
        <boxGeometry args={[23, 0.12, 90]} />
        <meshStandardMaterial color="#b8c1b9" />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} position={[9, 0.01, -35 + i * 8]}>
          <boxGeometry args={[0.12, 0.02, 3]} />
          <meshStandardMaterial color="#f4f1df" />
        </mesh>
      ))}
      {[-12, 12].map((x) => (
        <group key={x}>
          {Array.from({ length: 7 }, (_, i) => (
            <group key={i} position={[x, 0, -27 + i * 10]}>
              <mesh position={[0, 1.1, 0]} castShadow>
                <cylinderGeometry args={[0.1, 0.15, 2.2, 7]} />
                <meshStandardMaterial color="#7a7561" />
              </mesh>
              <mesh position={[0, 2.9, 0]} castShadow>
                <icosahedronGeometry args={[1.3, 2]} />
                <meshStandardMaterial color="#82996d" roughness={1} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}
function CameraRig({
  focused,
  reset,
  zoom,
}: {
  focused: boolean;
  reset: number;
  zoom: number;
}) {
  const controls = useRef<any>(null),
    first = useRef(true);
  const destination = useRef(new THREE.Vector3(28, 24, 31));
  useEffect(() => {
    destination.current.set(
      ...((focused ? [22, 20, 26] : [31, 30, 39]) as [number, number, number]),
    );
    destination.current.multiplyScalar(zoom);
    first.current = true;
  }, [focused, reset, zoom]);
  useFrame(({ camera }, dt) => {
    if (first.current) {
      camera.position.lerp(destination.current, 1 - Math.exp(-dt * 4));
      if (camera.position.distanceTo(destination.current) < 0.08)
        first.current = false;
      controls.current?.update();
    }
  });
  return (
    <OrbitControls
      ref={controls}
      target={[0, 6, 0]}
      makeDefault
      minDistance={13}
      maxDistance={100}
      maxPolarAngle={Math.PI / 2.1}
      onStart={() => {
        first.current = false;
      }}
      enableDamping
      dampingFactor={0.08}
    />
  );
}
export default function BuildingScene(props: Props) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [31, 30, 39], fov: 37, near: 0.1, far: 300 }}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.15,
      }}
      onCreated={({ gl }) => {
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
      }}
    >
      <color attach="background" args={["#e7ebe4"]} />
      <fog attach="fog" args={["#e7ebe4", 65, 155]} />
      <ambientLight intensity={1.15} />
      <hemisphereLight args={["#f6faf2", "#8e9a86", 1.6]} />
      <directionalLight
        position={[-17, 33, 20]}
        intensity={3.1}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-bias={-0.0005}
      />
      <directionalLight
        position={[20, 15, -15]}
        intensity={1.1}
        color="#dae7f6"
      />
      <Suspense fallback={null}>
        <Building {...props} />
        <Context focused={props.focused} />
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.16, 0]}
          receiveShadow
        >
          <planeGeometry args={[260, 260]} />
          <meshStandardMaterial color="#dce2d7" roughness={1} />
        </mesh>
        <Grid
          position={[0, -0.14, 0]}
          args={[180, 180]}
          cellSize={2}
          cellThickness={0.5}
          cellColor="#c7cec2"
          sectionSize={10}
          sectionThickness={0.5}
          sectionColor="#bfc8b9"
          fadeDistance={100}
          infiniteGrid
        />
        <ContactShadows
          position={[0, -0.1, 0]}
          opacity={0.27}
          scale={75}
          blur={2.6}
          far={24}
          resolution={512}
          frames={1}
        />
      </Suspense>
      <CameraRig
        focused={props.focused}
        reset={props.reset}
        zoom={props.zoom}
      />
    </Canvas>
  );
}
