"use client";

import dynamic from "next/dynamic";
import { WebGLGuard } from "./webgl-guard";

const LoginHeroCanvas = dynamic(
  () => import("./login-hero-canvas").then((m) => m.LoginHeroCanvas),
  { ssr: false }
);

export function LoginHero3D() {
  return (
    <WebGLGuard>
      <LoginHeroCanvas />
    </WebGLGuard>
  );
}
