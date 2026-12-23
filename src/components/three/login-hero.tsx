"use client";

import { useState } from "react";
import { LoginHeroCanvas } from "./login-hero-canvas";
import styles from "./login-hero.module.css";

const series = {
  Digital: [32, 46, 42, 58, 68, 84],
  Field: [48, 38, 64, 52, 76, 70],
};

export function LoginHero3D() {
  const [channel, setChannel] = useState<keyof typeof series>("Digital");
  return (
    <figure className={styles.chart}>
      <figcaption>
        <div>Recoveries <small>Sample data · ₹ lakh</small></div>
        <div role="group" aria-label="Recovery channel">
          {(["Digital", "Field"] as const).map((name) => (
            <button key={name} type="button" aria-pressed={channel === name}
              onClick={() => setChannel(name)}>{name}</button>
          ))}
        </div>
      </figcaption>
      <LoginHeroCanvas values={series[channel]} />
    </figure>
  );
}
