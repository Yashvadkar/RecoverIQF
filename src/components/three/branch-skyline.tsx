"use client";

import dynamic from "next/dynamic";
import type { DashboardByBranchRow } from "@/features/executive/queries";
import { WebGLGuard } from "./webgl-guard";

const BranchSkylineCanvas = dynamic(
  () => import("./branch-skyline-canvas").then((m) => m.BranchSkylineCanvas),
  { ssr: false }
);

export function BranchSkyline3D({
  branches,
}: {
  branches: DashboardByBranchRow[];
}) {
  return (
    <WebGLGuard>
      <BranchSkylineCanvas branches={branches} />
    </WebGLGuard>
  );
}
