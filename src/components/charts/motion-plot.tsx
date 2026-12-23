"use client";

import { ResponsiveContainer, type BarShapeProps } from "recharts";
import type { PointerEvent, ReactNode } from "react";
import styles from "./motion-plot.module.css";

function tilt(event: PointerEvent<HTMLDivElement>) {
  const node = event.currentTarget;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const bounds = node.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width - .5;
  const y = (event.clientY - bounds.top) / bounds.height - .5;
  node.style.setProperty("--pitch", -y * 9 + "deg");
  node.style.setProperty("--yaw", x * 8 + "deg");
}

function reset({ currentTarget }: PointerEvent<HTMLDivElement>) {
  currentTarget.style.removeProperty("--pitch");
  currentTarget.style.removeProperty("--yaw");
}

export function MotionPlot({ children, onResize }: {
  children: ReactNode;
  onResize?: (width: number, height: number) => void;
}) {
  return (
    <div className={styles.scene} onPointerMove={tilt} onPointerDown={tilt}
      onPointerLeave={reset} onPointerCancel={reset}
      onPointerUp={(event) => { if (event.pointerType !== "mouse") reset(event); }}>
      <div className={styles.plane} data-plot-plane="">
        <ResponsiveContainer width="100%" height="100%" onResize={onResize}>{children}</ResponsiveContainer>
      </div>
    </div>
  );
}

// Keep the front face on the exact value axis, including horizontal and negative bars.
function Prism({ x, y, width, height, fill, isActive }: BarShapeProps & { fill?: string }) {
  if (!width || !height) {
    // Draw a zero label at the baseline without inventing a nonzero bar.
    if (Math.max(width, height) < 11) return null;
    return (
      <text x={x + (width ? width / 2 : 7)} y={y + (height ? height / 2 + 4 : -5)}
        fontSize={11} fill="var(--muted-foreground)" textAnchor="middle">0</text>
    );
  }
  const w = Math.abs(width);
  const h = Math.abs(height);
  const d = Math.min(5, w / 4, h / 3);
  const top = `M0 0 l${d} ${-d} h${w} l${-d} ${d} Z`;
  const side = `M${w} 0 l${d} ${-d} v${h} l${-d} ${d} Z`;
  return (
    <g transform={`translate(${Math.min(x, x + width)} ${Math.min(y, y + height)})`}
      fill={fill ?? "var(--chart-1)"} className={styles.bar} data-active={isActive}>
      <rect width={w} height={h} />
      <path d={top} />
      <path d={top} fill="white" opacity=".35" />
      <path d={side} />
      <path d={side} fill="#04252a" opacity=".38" />
    </g>
  );
}

export const depthBar = { shape: Prism, activeBar: Prism } as const;
