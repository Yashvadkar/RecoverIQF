"use client";

import * as React from "react";
import { Canvas } from "@react-three/fiber";
import type { DashboardByBranchRow } from "@/features/executive/queries";

function rateColor(ratePct: number): string {
  if (ratePct >= 60) return "#2f855a";
  if (ratePct >= 30) return "#d69e2e";
  return "#c53030";
}

export function BranchSkylineCanvas({
  branches,
}: {
  branches: DashboardByBranchRow[];
}) {
  if (branches.length === 0) return null;

  const maxOverdue = Math.max(
    1,
    ...branches.map((b) => b.overdue_total ?? 0)
  );
  const spacing = 0.85;
  const startX = -((branches.length - 1) * spacing) / 2;

  return (
    <div className="h-64 w-full overflow-hidden rounded-xl border border-border bg-card">
      <Canvas
        frameloop="demand"
        dpr={[1, 1.5]}
        camera={{ position: [0, 2.8, 5.8], fov: 40 }}
        gl={{ antialias: true, powerPreference: "low-power" }}
      >
        <ambientLight intensity={0.75} />
        <directionalLight position={[5, 8, 5]} intensity={1.1} />
        <group position={[0, -1.0, 0]}>
          {branches.map((b, idx) => {
            const h = Math.max(
              0.25,
              ((b.overdue_total ?? 0) / maxOverdue) * 2.6
            );
            return (
              <mesh
                key={b.branch_id ?? idx}
                position={[startX + idx * spacing, h / 2, 0]}
              >
                <boxGeometry args={[0.5, h, 0.5]} />
                <meshStandardMaterial
                  color={rateColor(b.collection_rate_pct ?? 0)}
                  roughness={0.45}
                />
              </mesh>
            );
          })}
        </group>
      </Canvas>
    </div>
  );
}
