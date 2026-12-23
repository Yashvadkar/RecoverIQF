"use client";

import { useState, type PointerEvent } from "react";
import styles from "./login-hero.module.css";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];

function tilt(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const node = event.currentTarget;
  const rect = node.getBoundingClientRect();
  node.style.setProperty("--yaw", ((event.clientX - rect.left) / rect.width - .5) * 14 + "deg");
  node.style.setProperty("--pitch", (.5 - (event.clientY - rect.top) / rect.height) * 10 + "deg");
}

export function LoginHeroCanvas({ values }: { values: number[] }) {
  const [active, setActive] = useState(values.length - 1);
  const [preview, setPreview] = useState<number | null>(null);
  return (
    <div className={styles.scene} onPointerMove={tilt} onPointerLeave={({ currentTarget }) => {
      currentTarget.style.removeProperty("--yaw");
      currentTarget.style.removeProperty("--pitch");
      setPreview(null);
    }}>
      <div className={styles.plot}>
        {months.map((month, i) => (
          <button key={month} type="button" aria-pressed={active === i}
            aria-label={month + ", " + values[i] + " lakh rupees"}
            data-highlight={(preview ?? active) === i}
            onPointerEnter={(event) => { if (event.pointerType === "mouse") setPreview(i); }}
            onFocus={() => setPreview(null)}
            onClick={() => setActive(i)}>
            <span className={styles.column} style={{ height: values[i] + "%" }}>
              <strong>{values[i]}</strong>
              <span style={{ animationDelay: i * 60 + "ms" }} />
            </span>
            <span className={styles.month}>{month}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
