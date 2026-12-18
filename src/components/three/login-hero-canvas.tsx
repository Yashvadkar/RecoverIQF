"use client";

import * as React from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type { Group } from "three";

const BARS = [
  { x: -1.4, h: 0.9, color: "#1F4437" },
  { x: -0.7, h: 1.4, color: "#2D5A47" },
  { x: 0.0, h: 1.9, color: "#526438" },
  { x: 0.7, h: 2.3, color: "#748854" },
  { x: 1.4, h: 2.8, color: "#A6B88A" },
];

function AscendingBars() {
  const groupRef = React.useRef<Group>(null);
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const t = state.clock.elapsedTime;
    const targetRotY = state.pointer.x * 0.45 + Math.sin(t * 0.45) * 0.18;
    const targetRotX = -state.pointer.y * 0.22;
    group.rotation.y += (targetRotY - group.rotation.y) * Math.min(1, delta * 5);
    group.rotation.x += (targetRotX - group.rotation.x) * Math.min(1, delta * 5);
    group.position.y = -0.8 + Math.sin(t * 1.1) * 0.05;
  });

  return (
    <group ref={groupRef} position={[0, -0.8, 0]}>
      {BARS.map((b, idx) => {
        const isHovered = hoveredIdx === idx;
        return (
          <mesh
            key={b.x}
            position={[b.x, b.h / 2 + (isHovered ? 0.12 : 0), 0]}
            scale={isHovered ? [1.12, 1.08, 1.12] : [1, 1, 1]}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredIdx(idx);
            }}
            onPointerOut={() => setHoveredIdx(null)}
          >
            <boxGeometry args={[0.42, b.h, 0.42]} />
            <meshStandardMaterial
              color={isHovered ? "#C4D3A9" : b.color}
              roughness={0.35}
              metalness={0.12}
            />
          </mesh>
        );
      })}
    </group>
  );
}

export function LoginHeroCanvas() {
  return (
    <div className="h-44 w-full overflow-hidden rounded-xl border border-sidebar-border bg-sidebar-accent/40">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 1.4, 4.6], fov: 38 }}
        gl={{ antialias: true, powerPreference: "low-power" }}
      >
        <ambientLight intensity={0.7} />
        <directionalLight position={[4, 6, 4]} intensity={1.1} />
        <AscendingBars />
      </Canvas>
    </div>
  );
}
