import { gsap } from "gsap";
import { useLayoutEffect, useRef, useState } from "react";
import type { Guide } from "@/domain/guides";
import styles from "./guide-preview.module.css";
import { whenMotion } from "./tempo-motion";

export function useGuidePreview(guide: Guide) {
  const card = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLSpanElement>(null);
  const cue = useRef<HTMLSpanElement>(null);
  const [index, choose] = useState(0);
  const step = guide.steps[index] ?? guide.steps[0];
  useLayoutEffect(() => {
    const root = card.current,
      preview = panel.current;
    if (!root || !preview) return;
    let current = 0;
    function seek(next: number) {
      current = Math.min(guide.steps.length - 1, Math.max(0, next));
      choose(current);
    }
    function move(event: PointerEvent) {
      if (event.pointerType === "touch" || !root || !preview) return;
      if (!root.dataset.preview) root.dataset.preview = "true";
      const { left, width } = preview.getBoundingClientRect();
      const minute = ((event.clientX - left) / width) * guide.minutes;
      seek(guide.steps.findLastIndex(([at]) => at <= minute));
    }
    function keys(event: KeyboardEvent) {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        seek(current + (event.key === "ArrowRight" ? 1 : -1));
      }
    }
    function hide() {
      if (root) delete root.dataset.preview;
      seek(0);
    }
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerleave", hide);
    root.addEventListener("keydown", keys);
    root.addEventListener("blur", hide);
    return () => {
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", hide);
      root.removeEventListener("keydown", keys);
      root.removeEventListener("blur", hide);
    };
  }, [guide]);
  useLayoutEffect(() => {
    const text = cue.current;
    if (text && step)
      return whenMotion(text, () => {
        gsap.from(text, {
          y: 5,
          opacity: 0.55,
          duration: 0.22,
          ease: "power2.out",
          clearProps: "opacity,transform",
        });
      });
  }, [step]);

  const preview = (
    <span className={styles.preview} aria-hidden="true">
      <span ref={panel} className={styles.intervals}>
        {guide.steps.map(([at], i) => (
          <span
            key={at}
            data-active={index === i}
            style={{ flex: (guide.steps[i + 1]?.[0] ?? guide.minutes) - at }}
          />
        ))}
      </span>
      <span ref={cue} className={styles.cue}>
        <strong>{step[0]} min</strong>
        {step[1]}
      </span>
    </span>
  );
  return {
    card,
    preview,
    description: `${step[0]} min. ${step[1]} Use left and right arrows to preview cues.`,
  };
}
