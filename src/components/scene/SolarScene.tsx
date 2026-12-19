"use client";
import {
  CameraControls,
  useProgress,
  useTexture,
} from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  BODIES,
  BODY_BY_ID,
  PLANET_IDS,
  type Body,
  type BodyId,
  type PlanetId,
} from "@/lib/bodies";
import { osculatingOrbit, type Vec3 } from "@/lib/ephemeris";
import { ephemeris } from "@/lib/client/ephemeris-client";
import { timeStore } from "@/lib/client/time-store";
import { overviewRadius, toOverview } from "@/lib/scale";
import { labelNodes, scenePositions, sceneVisible } from "./scene-state";

type Props = {
  selected: BodyId | null;
  onSelect: (id: BodyId) => void;
  resetSignal: number;
  reducedMotion: boolean;
};

export default function SolarScene(props: Props) {
  return (
    <>
      <Canvas
        camera={{ position: [0, 62, 92], fov: 42, near: 0.02, far: 3000 }}
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
        }}
      >
        <color attach="background" args={["#060a14"]} />
        <ambientLight intensity={0.07} />
        {/* The Sun is the only real light source: decay 0 keeps outer planets readable in the compressed scale. */}
        <pointLight
          position={[0, 0, 0]}
          intensity={2.8}
          decay={0}
          color="#fff4e6"
        />
        <Suspense fallback={null}>
          <Starfield />
          <Sun onSelect={props.onSelect} />
          {PLANET_IDS.map((id) => (
            <Planet
              key={id}
              body={BODY_BY_ID[id]}
              selected={props.selected === id}
              onSelect={props.onSelect}
              reducedMotion={props.reducedMotion}
            />
          ))}
        </Suspense>
        <Orbits selected={props.selected} />
        <LabelProjector />
        <CameraRig
          selected={props.selected}
          resetSignal={props.resetSignal}
          reducedMotion={props.reducedMotion}
        />
      </Canvas>
      <SceneLabels selected={props.selected} onSelect={props.onSelect} />
      <LoadingOverlay />
    </>
  );
}

/** DOM overlay (not drei <Html>: an <Html> inside a Suspense fallback crashes when it unmounts). */
function LoadingOverlay() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <p
      role="status"
      className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-haze"
    >
      Chargement des textures… {Math.round(progress)} %
    </p>
  );
}

/** Colour textures are sRGB; set once when drei loads them. */
const srgb = (t: THREE.Texture | THREE.Texture[]) => {
  for (const x of [t].flat()) {
    x.colorSpace = THREE.SRGBColorSpace;
    x.anisotropy = 4;
  }
};

function Starfield() {
  const tex = useTexture("/textures/2k_stars_milky_way.jpg", srgb);
  return (
    <mesh scale={-1}>
      <sphereGeometry args={[1500, 48, 48]} />
      {/* Dimmed so the sky never competes with the planets */}
      <meshBasicMaterial
        map={tex}
        color="#5d6680"
        side={THREE.FrontSide}
        depthWrite={false}
      />
    </mesh>
  );
}

function useGlowTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, "rgba(255,214,150,0.55)");
    grad.addColorStop(0.25, "rgba(255,170,80,0.18)");
    grad.addColorStop(0.6, "rgba(255,140,60,0.04)");
    grad.addColorStop(1, "rgba(255,140,60,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
}

function Sun({ onSelect }: { onSelect: (id: BodyId) => void }) {
  const body = BODY_BY_ID.sun;
  const tex = useTexture(body.texture, srgb);
  const glow = useGlowTexture();
  const mesh = useRef<THREE.Mesh>(null);
  const r = overviewRadius(body);
  useFrame((_, dt) => {
    if (mesh.current) mesh.current.rotation.y += dt * 0.02;
  });
  return (
    <group>
      <mesh
        ref={mesh}
        onClick={(e) => {
          e.stopPropagation();
          onSelect("sun");
        }}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <sphereGeometry args={[r, 64, 64]} />
        <meshBasicMaterial map={tex} color="#ffe3b8" toneMapped={false} />
      </mesh>
      <sprite scale={[r * 6.5, r * 6.5, 1]}>
        <spriteMaterial
          map={glow}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          transparent
        />
      </sprite>
    </group>
  );
}

const tmpAu: Vec3 = [0, 0, 0];
const tmpScene: Vec3 = [0, 0, 0];

function Planet({
  body,
  selected,
  onSelect,
  reducedMotion,
}: {
  body: Body;
  selected: boolean;
  onSelect: (id: BodyId) => void;
  reducedMotion: boolean;
}) {
  const id = body.id as PlanetId;
  const group = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Mesh>(null);
  const tex = useTexture(body.texture, srgb);
  const r = overviewRadius(body);
  const position = useMemo(() => new THREE.Vector3(), []);
  // Registered in an effect: a Strict Mode double-run of useMemo would leave a stale vector in the map.
  useEffect(() => {
    scenePositions.set(id, position);
    return () => void scenePositions.delete(id);
  }, [id, position]);
  const lastT = useRef<number | null>(null);

  useFrame((_, dt) => {
    const t = timeStore.get().t;
    const p = ephemeris.position(id, t, tmpAu);
    const g = group.current;
    if (!g) return;
    g.visible = p !== null;
    sceneVisible.set(id, p !== null);
    if (p) {
      toOverview(p, tmpScene);
      g.position.set(tmpScene[0], tmpScene[1], tmpScene[2]);
      position.copy(g.position);
    }
    // Spin with simulated time, capped so fast playback does not strobe (rotation is illustrative).
    if (spin.current && !reducedMotion) {
      const simDt =
        lastT.current === null ? 0 : (t - lastT.current) / 3_600_000;
      const ideal = (simDt / body.rotationHours) * Math.PI * 2;
      const cap = dt * 0.6;
      spin.current.rotation.y +=
        Math.max(-cap, Math.min(cap, ideal)) ||
        dt * 0.05 * Math.sign(body.rotationHours);
    }
    lastT.current = t;
  });

  // Axial tilt (obliquity) applied around the scene's X axis: orientation of the pole is indicative.
  const tilt = THREE.MathUtils.degToRad(body.obliquityDeg ?? 0);

  return (
    <group ref={group} visible={false}>
      <group rotation={[0, 0, tilt]}>
        <mesh
          ref={spin}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(id);
          }}
          onPointerOver={() => (document.body.style.cursor = "pointer")}
          onPointerOut={() => (document.body.style.cursor = "")}
        >
          <sphereGeometry args={[r, 48, 48]} />
          <meshStandardMaterial map={tex} roughness={0.95} metalness={0} />
        </mesh>
        {id === "earth" && <EarthLayers r={r} />}
        {id === "saturn" && <SaturnRings r={r} />}
      </group>
      {selected && <SelectionRing r={id === "saturn" ? r * 1.6 : r} />}
    </group>
  );
}

function EarthLayers({ r }: { r: number }) {
  const clouds = useTexture("/textures/2k_earth_clouds.jpg");
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.01;
  });
  const atmosphere = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        uniforms: { color: { value: new THREE.Color("#6fa8ff") } },
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 color;
          varying vec3 vNormal;
          void main() {
            float rim = pow(0.62 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
            gl_FragColor = vec4(color, clamp(rim, 0.0, 1.0) * 0.55);
          }`,
      }),
    [],
  );
  return (
    <>
      <mesh ref={ref} scale={1.012}>
        <sphereGeometry args={[r, 48, 48]} />
        <meshStandardMaterial
          alphaMap={clouds}
          transparent
          opacity={0.45}
          color="#ffffff"
          depthWrite={false}
        />
      </mesh>
      <mesh scale={1.09} material={atmosphere}>
        <sphereGeometry args={[r, 48, 48]} />
      </mesh>
    </>
  );
}

/** Rings from the C ring inner edge (1.24 Rs) to the A ring outer edge (2.27 Rs), Rs = 60 268 km. */
function SaturnRings({ r }: { r: number }) {
  const tex = useTexture("/textures/2k_saturn_ring_alpha.png", srgb);
  const geometry = useMemo(() => {
    const inner = r * 1.24;
    const outer = r * 2.27;
    const g = new THREE.RingGeometry(inner, outer, 160, 1);
    // Map the texture radially: u = 0 at the inner edge, 1 at the outer edge.
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      uv.setXY(i, (v.length() - inner) / (outer - inner), 0.5);
    }
    return g;
  }, [r]);
  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]}>
      <meshStandardMaterial
        map={tex}
        transparent
        side={THREE.DoubleSide}
        roughness={1}
        depthWrite={false}
      />
    </mesh>
  );
}

function SelectionRing({ r }: { r: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const camera = useThree((s) => s.camera);
  useFrame(() => ref.current?.quaternion.copy(camera.quaternion));
  return (
    <mesh ref={ref}>
      <ringGeometry args={[r * 1.5, r * 1.52, 128]} />
      <meshBasicMaterial
        color="#f2b45e"
        transparent
        opacity={0.45}
        toneMapped={false}
      />
    </mesh>
  );
}

/** Label height above each body's centre, in scene units. */
const labelOffset = (b: Body) => overviewRadius(b) * (b.id === "sun" ? 1.25 : b.id === "saturn" ? 1.6 : 1.35);

/** Projects every label onto the screen each frame. Labels are plain DOM nodes outside the canvas. */
const labelTmp = new THREE.Vector3();

function LabelProjector() {
  const v = labelTmp;
  useFrame(({ camera, size }) => {
    for (const b of BODIES) {
      const el = labelNodes.get(b.id);
      const p = scenePositions.get(b.id);
      if (!el || !p) continue;
      v.copy(p);
      v.y += labelOffset(b);
      v.project(camera);
      const shown = sceneVisible.get(b.id) !== false && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      el.style.visibility = shown ? "visible" : "hidden";
      if (shown) el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -50%)`;
    }
  });
  return null;
}

/** Clickable planet names over the scene (mouse shortcut; the accessible list is the explorer). */
function SceneLabels({ selected, onSelect }: { selected: BodyId | null; onSelect: (id: BodyId) => void }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {BODIES.map((b) => (
        <button
          key={b.id}
          ref={(el) => {
            if (el) labelNodes.set(b.id, el);
            else labelNodes.delete(b.id);
          }}
          type="button"
          tabIndex={-1}
          onClick={() => onSelect(b.id)}
          style={{ visibility: "hidden" }}
          className={`pointer-events-auto absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs transition-colors ${
            b.id === selected ? "bg-veille text-sky" : "text-star/80 hover:text-star"
          }`}
        >
          {b.name}
        </button>
      ))}
    </div>
  );
}

/** Osculating Kepler ellipses, recomputed from the JPL state vector as simulated time moves. */
function Orbits({ selected }: { selected: BodyId | null }) {
  const lines = useMemo(
    () =>
      PLANET_IDS.map(() => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute(
          "position",
          new THREE.BufferAttribute(new Float32Array(257 * 3), 3),
        );
        const mat = new THREE.LineBasicMaterial({
          color: "#6f8cc9",
          transparent: true,
          opacity: 0.32,
        });
        return new THREE.Line(geo, mat);
      }),
    [],
  );
  const lastT = useRef<number>(Number.NaN);
  const lastRequests = useRef(-1);
  const incomplete = useRef(true);
  useEffect(
    () => () =>
      lines.forEach(
        (l) => (l.geometry.dispose(), (l.material as THREE.Material).dispose()),
      ),
    [lines],
  );

  useFrame(() => {
    const t = timeStore.get().t;
    const req = ephemeris.status.requests;
    // Rebuild after 60 simulated days, on new data, or while some orbit still waits for its data.
    if (
      Math.abs(t - lastT.current) < 60 * 86_400_000 &&
      req === lastRequests.current &&
      !incomplete.current
    )
      return;
    lastT.current = t;
    lastRequests.current = req;
    incomplete.current = false;
    PLANET_IDS.forEach((id, i) => {
      const state = ephemeris.stateAt(id, t);
      const line = lines[i];
      line.visible = state !== null;
      if (!state) {
        incomplete.current = true;
        return;
      }
      const pts = osculatingOrbit(state, BODY_BY_ID[id].massKg, 256);
      const attr = line.geometry.attributes.position as THREE.BufferAttribute;
      pts.forEach((p, k) => {
        toOverview(p, tmpScene);
        attr.setXYZ(k, tmpScene[0], tmpScene[1], tmpScene[2]);
      });
      attr.needsUpdate = true;
      line.geometry.computeBoundingSphere();
    });
  });

  useEffect(() => {
    PLANET_IDS.forEach((id, i) => {
      const m = lines[i].material as THREE.LineBasicMaterial;
      m.color.set(id === selected ? "#f2b45e" : "#6f8cc9");
      m.opacity = id === selected ? 0.8 : 0.32;
    });
  }, [selected, lines]);

  return (
    <group>
      {lines.map((l, i) => (
        <primitive key={PLANET_IDS[i]} object={l} />
      ))}
    </group>
  );
}

const HOME = {
  pos: new THREE.Vector3(0, 62, 92),
  target: new THREE.Vector3(0, 0, 0),
};

function CameraRig({
  selected,
  resetSignal,
  reducedMotion,
}: {
  selected: BodyId | null;
  resetSignal: number;
  reducedMotion: boolean;
}) {
  const controls = useRef<CameraControls>(null);
  const followUntil = useRef(0);
  // Portrait screens: back the overview camera off so Neptune's orbit still fits the width.
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const homeK = aspect < 1.2 ? Math.min(2.4, 1.2 / aspect) : 1;
  const last = useRef(new THREE.Vector3());

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const smooth = !reducedMotion;
    if (!selected) {
      void c.setLookAt(HOME.pos.x * homeK, HOME.pos.y * homeK, HOME.pos.z * homeK, 0, 0, 0, smooth);
      return;
    }
    const target = scenePositions.get(selected) ?? new THREE.Vector3();
    const body = BODIES.find((b) => b.id === selected)!;
    const dist = Math.max(
      overviewRadius(body) * (selected === "sun" ? 6 : selected === "saturn" ? 13 : 10),
      2.2,
    );
    // Approach from the Sun-lit side, slightly above the ecliptic.
    const dir =
      target.lengthSq() > 0
        ? target.clone().normalize().multiplyScalar(-1)
        : new THREE.Vector3(0, 0, 1);
    dir
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.55)
      .setY(0.42)
      .normalize();
    const cam = target.clone().addScaledVector(dir, dist);
    void c.setLookAt(cam.x, cam.y, cam.z, target.x, target.y, target.z, smooth);
    last.current.copy(target);
    followUntil.current = performance.now() + (smooth ? 900 : 0);
  }, [selected, resetSignal, reducedMotion, homeK]);

  // Keep the selected body centred while time runs (after the focus transition has settled).
  useFrame(() => {
    const c = controls.current;
    if (
      !c ||
      !selected ||
      selected === "sun" ||
      performance.now() < followUntil.current
    )
      return;
    const p = scenePositions.get(selected);
    if (!p || p.distanceToSquared(last.current) === 0) return;
    const d = p.clone().sub(last.current);
    last.current.copy(p);
    const pos = c.getPosition(new THREE.Vector3()).add(d);
    const tgt = c.getTarget(new THREE.Vector3()).add(d);
    void c.setLookAt(pos.x, pos.y, pos.z, tgt.x, tgt.y, tgt.z, false);
  });

  return (
    <CameraControls
      ref={controls}
      makeDefault
      minDistance={0.8}
      maxDistance={400}
      smoothTime={0.55}
      dollySpeed={0.6}
    />
  );
}
