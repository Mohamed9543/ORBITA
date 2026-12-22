"use client";
import { CameraControls, useProgress, useTexture } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Body } from "@/lib/bodies";
import { BODY_IDS, PLANET_IDS, type BodyId, type PlanetId } from "@/lib/body-ids";
import { osculatingOrbit, type Vec3 } from "@/lib/ephemeris";
import { ephemeris } from "@/lib/client/ephemeris-client";
import { timeStore } from "@/lib/client/time-store";
import { overviewRadius, toOverview } from "@/lib/scale";
import { useI18n } from "@/components/providers/Preferences";
import { labelNodes, sceneApi, scenePositions, sceneVisible, type Insets } from "./scene-state";

type Props = {
  selected: BodyId | null;
  onSelect: (id: BodyId) => void;
  resetSignal: number;
  reducedMotion: boolean;
  /** Canvas area hidden by panels: the camera centres and fits the scene in what remains. */
  insets: Insets;
  bodiesById: Record<BodyId, Body>;
};

const SPACE = "#030405";

/**
 * The 3D overview. Positions are the interpolated JPL vectors passed through the display transform of
 * src/lib/scale.ts; nothing here changes a scientific value. Theme changes never touch this tree:
 * the space viewport is dark in both themes, so no texture, geometry or camera is recreated.
 */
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
        <color attach="background" args={[SPACE]} />
        <ambientLight intensity={0.09} />
        {/* The Sun is the only real light source: decay 0 keeps outer planets readable in the compressed scale. */}
        <pointLight position={[0, 0, 0]} intensity={2.9} decay={0} color="#fff4e6" />
        <Suspense fallback={null}>
          <Starfield />
        </Suspense>
        <Suspense fallback={null}>
          <Sun body={props.bodiesById.sun} onSelect={props.onSelect} />
          {PLANET_IDS.map((id) => (
            <Planet key={id} body={props.bodiesById[id]} selected={props.selected === id} onSelect={props.onSelect} reducedMotion={props.reducedMotion} />
          ))}
        </Suspense>
        <Orbits selected={props.selected} bodiesById={props.bodiesById} />
        <LabelProjector selected={props.selected} bodiesById={props.bodiesById} />
        <CameraRig selected={props.selected} resetSignal={props.resetSignal} reducedMotion={props.reducedMotion} insets={props.insets} bodiesById={props.bodiesById} />
      </Canvas>
      <SceneLabels selected={props.selected} onSelect={props.onSelect} />
      <LoadingOverlay />
    </>
  );
}

/** DOM overlay (not drei <Html>: each <Html> mounts its own React root, which React 19 refuses to unmount mid-render). */
function LoadingOverlay() {
  const { active, progress } = useProgress();
  const { t } = useI18n();
  if (!active) return null;
  return (
    <p role="status" className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-space-fg/70">
      {t.scene.textures(Math.round(progress))}
    </p>
  );
}

/** Colour textures are sRGB; set once when drei loads them. */
const srgb = (t: THREE.Texture | THREE.Texture[]) => {
  for (const x of [t].flat()) {
    x.colorSpace = THREE.SRGBColorSpace;
    x.anisotropy = 8;
  }
};

// Sample the celestial map by viewing direction. Camera translation must not move distant stars.
// The rotation converts the scene's ecliptic J2000 axes to the map's equatorial J2000 axes.
const skyVertex = /* glsl */ `
  uniform mat4 projectionInverse;
  uniform mat4 cameraWorld;
  varying vec3 direction;
  void main() {
    vec4 ray = projectionInverse * vec4(position.xy, 1.0, 1.0);
    direction = mat3(cameraWorld) * ray.xyz;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;
const skyFragment = /* glsl */ `
  #include <common>
  uniform sampler2D skyMap;
  varying vec3 direction;
  void main() {
    vec3 d = normalize(direction);
    vec3 equatorial = vec3(d.x, 0.917482 * d.y - 0.397777 * d.z, 0.397777 * d.y + 0.917482 * d.z);
    gl_FragColor = texture2D(skyMap, equirectUv(equatorial));
    #include <colorspace_fragment>
  }
`;

function Starfield() {
  const camera = useThree((s) => s.camera);
  const maxTextureSize = useThree((s) => s.gl.capabilities.maxTextureSize);
  const highResolution = maxTextureSize >= 8192 && typeof window !== "undefined" && window.matchMedia("(min-width: 1024px) and (pointer: fine)").matches;
  const tex = useTexture(`/textures/nasa-starmap-2020-${highResolution ? "8k" : "4k"}.webp`, srgb);
  const skyTexture = useMemo(() => {
    const copy = tex.clone();
    copy.wrapS = THREE.RepeatWrapping;
    copy.needsUpdate = true;
    return copy;
  }, [tex]);
  const uniforms = useMemo(() => ({
    skyMap: { value: skyTexture },
    projectionInverse: { value: camera.projectionMatrixInverse },
    cameraWorld: { value: camera.matrixWorld },
  }), [skyTexture, camera]);
  useEffect(() => () => skyTexture.dispose(), [skyTexture]);
  return (
    <mesh frustumCulled={false} renderOrder={-1000}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial uniforms={uniforms} vertexShader={skyVertex} fragmentShader={skyFragment} depthTest={false} depthWrite={false} toneMapped={false} />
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
    grad.addColorStop(0.25, "rgba(255,170,80,0.16)");
    grad.addColorStop(0.6, "rgba(255,140,60,0.035)");
    grad.addColorStop(1, "rgba(255,140,60,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
}

const pointer = {
  onPointerOver: () => (document.body.style.cursor = "pointer"),
  onPointerOut: () => (document.body.style.cursor = ""),
};

function Sun({ body, onSelect }: { body: Body; onSelect: (id: BodyId) => void }) {
  const tex = useTexture(body.texture, srgb);
  const glow = useGlowTexture();
  const mesh = useRef<THREE.Mesh>(null);
  const r = overviewRadius(body);
  useEffect(() => () => glow.dispose(), [glow]);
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
        {...pointer}
      >
        <sphereGeometry args={[r, 64, 64]} />
        <meshBasicMaterial map={tex} color="#ffe3b8" toneMapped={false} />
      </mesh>
      <sprite scale={[r * 6, r * 6, 1]}>
        <spriteMaterial map={glow} blending={THREE.AdditiveBlending} depthWrite={false} transparent />
      </sprite>
    </group>
  );
}

const tmpAu: Vec3 = [0, 0, 0];
const tmpScene: Vec3 = [0, 0, 0];

function Planet({ body, selected, onSelect, reducedMotion }: { body: Body; selected: boolean; onSelect: (id: BodyId) => void; reducedMotion: boolean }) {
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
      const simDt = lastT.current === null ? 0 : (t - lastT.current) / 3_600_000;
      const ideal = (simDt / body.rotationHours) * Math.PI * 2;
      const cap = dt * 0.6;
      spin.current.rotation.y += Math.max(-cap, Math.min(cap, ideal)) || dt * 0.05 * Math.sign(body.rotationHours);
    }
    lastT.current = t;
  });

  // Axial tilt (obliquity) applied around the scene's Z axis: the orientation of the pole is indicative.
  const tilt = THREE.MathUtils.degToRad(body.obliquityDeg ?? 0);
  const giant = r > 1;

  return (
    <group ref={group} visible={false}>
      <group rotation={[0, 0, tilt]}>
        <mesh
          ref={spin}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(id);
          }}
          {...pointer}
        >
          <sphereGeometry args={[r, giant ? 96 : 64, giant ? 96 : 64]} />
          <meshStandardMaterial map={tex} roughness={id === "earth" ? 0.75 : 0.95} metalness={0} />
        </mesh>
        {id === "earth" && <EarthLayers r={r} reducedMotion={reducedMotion} />}
        {id === "saturn" && <SaturnRings r={r} />}
      </group>
      {selected && <SelectionRing r={id === "saturn" ? r * 1.6 : r} />}
    </group>
  );
}

function EarthLayers({ r, reducedMotion }: { r: number; reducedMotion: boolean }) {
  const clouds = useTexture("/textures/2k_earth_clouds.jpg");
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (ref.current && !reducedMotion) ref.current.rotation.y += dt * 0.012;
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
            float rim = pow(0.64 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
            gl_FragColor = vec4(color, clamp(rim, 0.0, 1.0) * 0.5);
          }`,
      }),
    [],
  );
  useEffect(() => () => atmosphere.dispose(), [atmosphere]);
  return (
    <>
      {/* Cloud layer: the cloud map drives opacity, lit by the Sun like the surface. */}
      <mesh ref={ref} scale={1.014}>
        <sphereGeometry args={[r, 64, 64]} />
        <meshStandardMaterial alphaMap={clouds} transparent opacity={0.7} color="#ffffff" roughness={1} depthWrite={false} />
      </mesh>
      <mesh scale={1.08} material={atmosphere}>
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
    const g = new THREE.RingGeometry(inner, outer, 192, 1);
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
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]}>
      {/* Slight emissive floor keeps the unlit side of the rings legible without looking self-lit. */}
      <meshStandardMaterial map={tex} transparent side={THREE.DoubleSide} roughness={1} depthWrite={false} emissive="#3a3226" emissiveIntensity={0.25} />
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
      <meshBasicMaterial color="#f2b45e" transparent opacity={0.45} toneMapped={false} />
    </mesh>
  );
}

/** Label height above each body's centre, in scene units. */
const labelOffset = (b: Body) => overviewRadius(b) * (b.id === "sun" ? 1.25 : b.id === "saturn" ? 1.6 : 1.35);

/**
 * Label priority when two labels would overlap on screen: the selection first, then the Sun, then
 * the planets most visitors look for. Lower-priority labels are hidden, never moved off their body.
 */
const PRIORITY: BodyId[] = ["sun", "earth", "jupiter", "saturn", "mars", "venus", "uranus", "neptune", "mercury"];
const labelTmp = new THREE.Vector3();
const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];

function LabelProjector({ selected, bodiesById }: { selected: BodyId | null; bodiesById: Record<BodyId, Body> }) {
  const order = useMemo(() => (selected ? [selected, ...PRIORITY.filter((id) => id !== selected)] : PRIORITY), [selected]);
  useFrame(({ camera, size }) => {
    placed.length = 0;
    for (const id of order) {
      const el = labelNodes.get(id);
      const p = scenePositions.get(id);
      if (!el || !p) continue;
      const v = labelTmp.copy(p);
      v.y += labelOffset(bodiesById[id]);
      v.project(camera);
      let shown = sceneVisible.get(id) !== false && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
      if (shown) {
        const x = ((v.x + 1) / 2) * size.width;
        const y = ((1 - v.y) / 2) * size.height;
        const w = el.offsetWidth / 2 + 3;
        const h = el.offsetHeight / 2 + 2;
        const box = { x0: x - w, y0: y - h, x1: x + w, y1: y + h };
        shown = !placed.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0);
        if (shown) {
          placed.push(box);
          el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        }
      }
      el.style.visibility = shown ? "visible" : "hidden";
    }
  });
  return null;
}

/** Clickable planet names over the scene (a mouse shortcut; the accessible path is the explorer list). */
function SceneLabels({ selected, onSelect }: { selected: BodyId | null; onSelect: (id: BodyId) => void }) {
  const { bodies } = useI18n();
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {BODY_IDS.map((id) => (
        <button
          key={id}
          ref={(el) => {
            if (el) labelNodes.set(id, el);
            else labelNodes.delete(id);
          }}
          type="button"
          tabIndex={-1}
          onClick={() => onSelect(id)}
          style={{ visibility: "hidden", textShadow: id === selected ? undefined : "0 1px 3px #000c" }}
          className={`pointer-events-auto absolute left-0 top-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs transition-colors ${
            id === selected ? "bg-[#f2b45e] font-medium text-[#0b0f19]" : "text-space-fg/80 hover:text-space-fg"
          }`}
        >
          {bodies[id].name}
        </button>
      ))}
    </div>
  );
}

/** Osculating Kepler ellipses, recomputed from the JPL state vector as simulated time moves. */
function Orbits({ selected, bodiesById }: { selected: BodyId | null; bodiesById: Record<BodyId, Body> }) {
  const lines = useMemo(
    () =>
      PLANET_IDS.map(() => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(257 * 3), 3));
        const mat = new THREE.LineBasicMaterial({ color: "#6f8cc9", transparent: true, opacity: 0.34 });
        return new THREE.Line(geo, mat);
      }),
    [],
  );
  const lastT = useRef<number>(Number.NaN);
  const lastRequests = useRef(-1);
  const incomplete = useRef(true);
  useEffect(() => { incomplete.current = true; }, [bodiesById]);
  useEffect(() => () => lines.forEach((l) => (l.geometry.dispose(), (l.material as THREE.Material).dispose())), [lines]);

  useFrame(() => {
    const t = timeStore.get().t;
    if (ephemeris.status.source !== "redis") {
      lines.forEach((line) => { line.visible = false; });
      incomplete.current = true;
      return;
    }
    const req = ephemeris.status.requests;
    // Rebuild after 60 simulated days, on new data, or while some orbit still waits for its data.
    if (Math.abs(t - lastT.current) < 60 * 86_400_000 && req === lastRequests.current && !incomplete.current) return;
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
      const pts = osculatingOrbit(state, bodiesById[id].massKg, 256);
      const attr = line.geometry.attributes.position as THREE.BufferAttribute;
      pts.forEach((p, k) => {
        toOverview(p, tmpScene);
        attr.setXYZ(k, tmpScene[0], tmpScene[1], tmpScene[2]);
      });
      attr.needsUpdate = true;
      line.geometry.computeBoundingSphere();
    });
  });

  // The selected orbit is drawn in the accent colour; the others recede while a planet is in focus.
  useEffect(() => {
    PLANET_IDS.forEach((id, i) => {
      const m = lines[i].material as THREE.LineBasicMaterial;
      m.color.set(id === selected ? "#f2b45e" : "#6f8cc9");
      m.opacity = id === selected ? 0.85 : selected ? 0.2 : 0.34;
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

/** Overview direction: above the ecliptic, ~34° elevation. Distance is computed to fit the free area. */
const HOME_DIR = new THREE.Vector3(0, 62, 92).normalize();
const SYSTEM_RADIUS = 57; // Neptune's orbit in overview units, plus a margin
const HALF_FOV = THREE.MathUtils.degToRad(21);

/** Close-up distance per body, in multiples of its display radius. */
const FRAMING: Partial<Record<BodyId, number>> = { sun: 5.5, saturn: 6.4, jupiter: 4.2, earth: 4.4 };
const ELEVATION: Partial<Record<BodyId, number>> = { saturn: 0.62 }; // look down on the rings

function CameraRig({ selected, resetSignal, reducedMotion, insets, bodiesById }: { selected: BodyId | null; resetSignal: number; reducedMotion: boolean; insets: Insets; bodiesById: Record<BodyId, Body> }) {
  const controls = useRef<CameraControls>(null);
  const followUntil = useRef(0);
  const last = useRef(new THREE.Vector3());
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);

  // Centre the projection on the free area between the panels (no layout jump, labels follow).
  const freeW = Math.max(120, size.width - insets.left - insets.right);
  const freeH = Math.max(120, size.height - insets.top - insets.bottom);
  const dx = (insets.left - insets.right) / 2;
  const dy = (insets.top - insets.bottom) / 2;
  useEffect(() => {
    camera.setViewOffset(size.width, size.height, -dx, -dy, size.width, size.height);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height, dx, dy]);

  // Distance that fits Neptune's orbit inside the free area (the orbit plane is seen at ~34°).
  const homeDist = useMemo(() => {
    const k = size.height / Math.tan(HALF_FOV);
    const byW = (SYSTEM_RADIUS * k) / freeW;
    const byH = (SYSTEM_RADIUS * 0.62 * k) / freeH;
    // Extra margin in portrait: the near side of the tilted orbits is magnified by perspective.
    return Math.min(560, Math.max(70, byW, byH) * (freeH > freeW ? 1.3 : 1.1));
  }, [size.height, freeW, freeH]);

  useEffect(() => {
    sceneApi.zoom = (factor) => {
      const c = controls.current;
      if (c) void c.dollyTo(THREE.MathUtils.clamp(c.distance * factor, 0.8, 600), !reducedMotion);
    };
  }, [reducedMotion]);

  // Frame the overview or the selected body. Re-runs when the free area changes so framing stays right.
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const smooth = !reducedMotion;
    if (!selected) {
      const p = HOME_DIR.clone().multiplyScalar(homeDist);
      void c.setLookAt(p.x, p.y, p.z, 0, 0, 0, smooth);
      return;
    }
    const target = scenePositions.get(selected) ?? new THREE.Vector3();
    const body = bodiesById[selected];
    // Fit by the narrower side of the free area so the body never ends up behind a panel.
    const fit = Math.max(1, size.height / freeH, (size.height / freeW) * 1.25);
    const dist = Math.max(overviewRadius(body) * (FRAMING[selected] ?? 5) * fit, 1.6);
    // Approach from the Sun-lit side, slightly above the ecliptic.
    const dir = target.lengthSq() > 0 ? target.clone().normalize().multiplyScalar(-1) : new THREE.Vector3(0, 0, 1);
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.55).setY(ELEVATION[selected] ?? 0.38).normalize();
    const cam = target.clone().addScaledVector(dir, dist);
    void c.setLookAt(cam.x, cam.y, cam.z, target.x, target.y, target.z, smooth);
    last.current.copy(target);
    followUntil.current = performance.now() + (smooth ? 900 : 0);
    // The free area is read through homeDist/fit; resetSignal re-frames on demand.
  }, [selected, resetSignal, reducedMotion, homeDist, size.height, freeW, freeH, bodiesById]);

  // Keep the selected body centred while time runs (after the focus transition has settled).
  // Only the delta is applied, so a manual orbit around the planet is preserved.
  useFrame(() => {
    const c = controls.current;
    if (!c || !selected || selected === "sun" || performance.now() < followUntil.current) return;
    const p = scenePositions.get(selected);
    if (!p || p.distanceToSquared(last.current) === 0) return;
    const d = p.clone().sub(last.current);
    last.current.copy(p);
    const pos = c.getPosition(new THREE.Vector3()).add(d);
    const tgt = c.getTarget(new THREE.Vector3()).add(d);
    void c.setLookAt(pos.x, pos.y, pos.z, tgt.x, tgt.y, tgt.z, false);
  });

  return <CameraControls ref={controls} makeDefault minDistance={0.8} maxDistance={600} smoothTime={reducedMotion ? 0 : 0.6} dollySpeed={0.6} />;
}
