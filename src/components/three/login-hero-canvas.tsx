"use client";

import * as React from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type { Group, Mesh } from "three";

const BARS = [
  { x: -1.35, h: 0.85, color: "#1F4437", label: "Intake", metric: "204 Cases" },
  { x: -0.68, h: 1.3, color: "#2D5A47", label: "Scored", metric: "Explainable" },
  { x: 0.0, h: 1.75, color: "#526438", label: "Field GPS", metric: "Pin-Routed" },
  { x: 0.68, h: 2.15, color: "#748854", label: "PayLink", metric: "Capped 08-19" },
  { x: 1.35, h: 2.6, color: "#A6B88A", label: "Settled", metric: "SHA-256" },
] as const;

const ORBIT_NODES = [
  { radius: 2.1, speed: 0.55, y: 0.55, phase: 0, size: 0.065, color: "#A6B88A" },
  { radius: 2.35, speed: -0.4, y: 1.25, phase: 2.1, size: 0.055, color: "#C4D3A9" },
  { radius: 1.9, speed: 0.7, y: 1.85, phase: 4.2, size: 0.05, color: "#8FA86B" },
];

function OrbitingNode({
  radius,
  speed,
  y,
  phase,
  size,
  color,
}: (typeof ORBIT_NODES)[number]) {
  const ref = React.useRef<Mesh>(null);
  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const t = state.clock.elapsedTime * speed + phase;
    m.position.x = Math.cos(t) * radius;
    m.position.z = Math.sin(t) * radius * 0.55;
    m.position.y = y + Math.sin(t * 1.8) * 0.12;
  });
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[size, 16, 16]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.45}
        roughness={0.25}
      />
    </mesh>
  );
}

function RecoveryLattice({
  hoveredIdx,
  setHoveredIdx,
}: {
  hoveredIdx: number | null;
  setHoveredIdx: (idx: number | null) => void;
}) {
  const groupRef = React.useRef<Group>(null);
  const ring1Ref = React.useRef<Mesh>(null);
  const ring2Ref = React.useRef<Mesh>(null);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const group = groupRef.current;
    if (group) {
      const targetRotY = state.pointer.x * 0.42 + Math.sin(t * 0.35) * 0.14;
      const targetRotX = -state.pointer.y * 0.18 + 0.06;
      group.rotation.y += (targetRotY - group.rotation.y) * Math.min(1, delta * 4.5);
      group.rotation.x += (targetRotX - group.rotation.x) * Math.min(1, delta * 4.5);
      group.position.y = -0.95 + Math.sin(t * 0.9) * 0.04;
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z = t * 0.18;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.z = -t * 0.12;
    }
  });

  return (
    <group ref={groupRef} position={[0, -0.95, 0]}>
      {/* Architectural base platform */}
      <mesh position={[0, -0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.65, 2.25, 48]} />
        <meshStandardMaterial
          color="#2D5A47"
          transparent
          opacity={0.22}
          roughness={0.6}
        />
      </mesh>

      {/* Counter-rotating telemetry rings */}
      <mesh ref={ring1Ref} position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.95, 0.014, 12, 64]} />
        <meshStandardMaterial color="#8FA86B" transparent opacity={0.55} />
      </mesh>
      <mesh ref={ring2Ref} position={[0, 1.15, 0]} rotation={[Math.PI / 2.2, 0.15, 0]}>
        <torusGeometry args={[2.2, 0.01, 10, 64]} />
        <meshStandardMaterial color="#A6B88A" transparent opacity={0.35} />
      </mesh>

      {/* Ascending recovery pillars */}
      {BARS.map((b, idx) => {
        const isHovered = hoveredIdx === idx;
        return (
          <group key={b.x} position={[b.x, 0, 0]}>
            <mesh
              position={[0, b.h / 2 + (isHovered ? 0.1 : 0), 0]}
              scale={isHovered ? [1.14, 1.07, 1.14] : [1, 1, 1]}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredIdx(idx);
              }}
              onPointerOut={() => setHoveredIdx(null)}
            >
              <boxGeometry args={[0.38, b.h, 0.38]} />
              <meshStandardMaterial
                color={isHovered ? "#C4D3A9" : b.color}
                roughness={0.3}
                metalness={0.18}
              />
            </mesh>
            {/* Glowing top cap */}
            <mesh position={[0, b.h + (isHovered ? 0.19 : 0.04), 0]}>
              <boxGeometry args={[0.4, 0.045, 0.4]} />
              <meshStandardMaterial
                color="#C4D3A9"
                emissive="#8FA86B"
                emissiveIntensity={isHovered ? 0.8 : 0.3}
              />
            </mesh>
          </group>
        );
      })}

      {/* Orbiting data nodes */}
      {ORBIT_NODES.map((node, i) => (
        <OrbitingNode key={i} {...node} />
      ))}
    </group>
  );
}

export function LoginHeroCanvas() {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);
  const activeBar = hoveredIdx !== null ? BARS[hoveredIdx] : null;

  return (
    <div className="relative h-52 w-full overflow-hidden rounded-xl border border-sidebar-border bg-sidebar-accent/50">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 1.55, 5.1], fov: 36 }}
        gl={{ antialias: true, powerPreference: "low-power" }}
      >
        <ambientLight intensity={0.75} />
        <directionalLight position={[4, 6, 4]} intensity={1.15} />
        <pointLight position={[-3, 2, 2]} intensity={0.45} color="#A6B88A" />
        <RecoveryLattice hoveredIdx={hoveredIdx} setHoveredIdx={setHoveredIdx} />
      </Canvas>

      {/* Institutional telemetry HUD */}
      <div className="pointer-events-none absolute inset-x-3 top-2.5 flex items-center justify-between text-[10px] font-medium tracking-wider uppercase text-sidebar-foreground/75">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 animate-pulse rounded-full bg-[#A6B88A]" />
          {activeBar ? `${activeBar.label} · ${activeBar.metric}` : "Portfolio Lattice · 204 Cases"}
        </span>
        <span className="rounded border border-sidebar-border/80 bg-sidebar/70 px-1.5 py-0.5 text-[9px] text-sidebar-primary">
          08:00–19:00 IST
        </span>
      </div>
    </div>
  );
}
