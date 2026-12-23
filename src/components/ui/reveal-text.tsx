import { Fragment } from "react";
import styles from "./reveal-text.module.css";

interface RevealTextProps {
  text: string;
  tone?: "ink" | "light" | "plain";
  delay?: number;
}

/** Keep the heading and its real spaces in the document, even without JS. */
export function RevealText({ text, tone = "ink", delay = 0 }: RevealTextProps) {
  const words = text.trim().split(/\s+/);
  return (
    <span data-reveal="" className={styles[tone]} key={text}>
      {words.map((word, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className={styles.word}
            style={{ animationDelay: (delay + Math.min(i, 5) * 72) + "ms" }}>
            {word}
          </span>
        </Fragment>
      ))}
    </span>
  );
}
