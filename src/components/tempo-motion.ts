import { animate, stagger } from "animejs";
import { gsap } from "gsap";
import { useLayoutEffect, useRef } from "react";

// A media change or a React unmount must restore the usable resting UI.
export function whenMotion(root: HTMLElement, setup: gsap.ContextFunc) {
  const media = gsap.matchMedia(root);
  media.add("(prefers-reduced-motion: no-preference)", setup);
  return () => media.revert();
}

// Sync with the CSS wipe already running when React hydrates the page.
function entryDelay() {
  const wipe = document
    .querySelector("[data-tempo-splash]")
    ?.getAnimations()[0];
  if (!wipe?.effect) return 0;
  const remaining =
    (wipe.effect.getComputedTiming().delay ?? 0) - Number(wipe.currentTime);
  return Math.max(0, remaining / 1000);
}

function poster(hero: HTMLElement, delay: number) {
  const title = hero.querySelector<HTMLElement>(".hero-type");
  const athlete = hero.querySelector<HTMLElement>(".hero-portrait");
  const start = hero.querySelector<HTMLButtonElement>(".orange");
  if (!title || !athlete || !start) return;

  // Keep the crop, skew and responsive type scale on the inner elements.
  const intro = gsap.timeline({ delay, defaults: { ease: "power3.out" } });
  intro
    .from(
      title.querySelectorAll("b"),
      {
        yPercent: 55,
        xPercent: -24,
        skewX: -15,
        opacity: 0,
        stagger: 0.038,
        duration: 0.58,
        clearProps: "transform,opacity",
      },
      0,
    )
    .from(athlete, { xPercent: 4, duration: 0.87 }, 0)
    .fromTo(
      hero.querySelector(".hero-signature"),
      { clipPath: "inset(-20% 100% -70% 0)" },
      {
        clipPath: "inset(-20% -10% -70% 0)",
        duration: 0.54,
        ease: "power2.inOut",
        clearProps: "clipPath",
      },
      0.44,
    )
    .fromTo(
      hero.querySelector(".hero-shine"),
      { xPercent: -125, opacity: 1 },
      {
        xPercent: 25,
        x: () => hero.clientWidth,
        duration: 1.16,
        ease: "power1.inOut",
        clearProps: "transform,opacity",
      },
      0.24,
    );

  // Start Run puts the lettering into a short sprint, leaving two outlines.
  const sprint = gsap
    .timeline({
      paused: true,
      defaults: { duration: 0.34, ease: "power3.out" },
    })
    .to(title.querySelector(".sprint"), { color: "#ff601c", "--echo": 1 }, 0);
  const enter = () => sprint.play();
  const leave = () => sprint.reverse();
  start.addEventListener("pointerenter", enter);
  start.addEventListener("pointerleave", leave);
  start.addEventListener("focus", enter);
  start.addEventListener("blur", leave);
  const typeX = gsap.quickTo(title, "x", {
    duration: 0.52,
    ease: "power3.out",
  });
  const athleteX = gsap.quickTo(athlete, "x", {
    duration: 0.66,
    ease: "power3.out",
  });
  function move(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    const rect = hero.getBoundingClientRect();
    const delta = (e.clientX - rect.left) / rect.width - 0.5;
    typeX(-delta * 18);
    athleteX(delta * 32);
  }
  function reset() {
    typeX(0);
    athleteX(0);
  }
  hero.addEventListener("pointermove", move);
  hero.addEventListener("pointerleave", reset);
  return () => {
    start.removeEventListener("pointerenter", enter);
    start.removeEventListener("pointerleave", leave);
    start.removeEventListener("focus", enter);
    start.removeEventListener("blur", leave);
    hero.removeEventListener("pointermove", move);
    hero.removeEventListener("pointerleave", reset);
  };
}

export function usePageMotion() {
  const main = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const root = main.current;
    if (!root) return;
    return whenMotion(root, () => {
      const hero = root.querySelector<HTMLElement>(".hero");
      const delay = entryDelay();
      const cleanup = hero && poster(hero, delay);
      const headings = root.querySelectorAll(".page-title");
      if (headings.length)
        gsap.fromTo(
          headings,
          { clipPath: "inset(0 100% -10% 0)" },
          {
            clipPath: "inset(0 -5% -10% 0)",
            delay,
            duration: 0.48,
            ease: "power3.out",
            clearProps: "clipPath",
          },
        );
      const cards = root.querySelectorAll(".guide-card");
      if (cards.length)
        gsap.from(cards, {
          delay,
          y: 18,
          opacity: 0.35,
          stagger: 0.065,
          duration: 0.5,
          ease: "power3.out",
          clearProps: "opacity,transform",
        });
      return () => cleanup?.();
    });
  }, []);
  return main;
}

export function useProgressMotion(signature: string) {
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = card.current;
    if (!root || !signature) return;
    return whenMotion(root, () => {
      const delay = stagger(36, { start: entryDelay() * 1000 });
      const bars = animate(root.querySelectorAll(".track i"), {
        scaleY: [0, 1],
        duration: 520,
        delay,
        ease: "outQuart",
      });
      const digits = animate(root.querySelectorAll(".distance b"), {
        y: ["105%", "0%"],
        duration: 470,
        delay,
        ease: "outQuart",
      });
      return () => {
        digits.revert();
        bars.revert();
      };
    });
  }, [signature]);
  return card;
}

export function useRouteMotion(selectedId?: string) {
  const planner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = planner.current;
    if (!root) return;
    return whenMotion(root, () => {
      gsap.from(root.querySelector(".planner-heading h1"), {
        delay: entryDelay(),
        opacity: 0.3,
        x: -18,
        duration: 0.42,
        ease: "power3.out",
        clearProps: "opacity,transform",
      });
    });
  }, []);
  useLayoutEffect(() => {
    const root = planner.current;
    if (!root || !selectedId) return;
    return whenMotion(root, () => {
      const values = root.querySelectorAll(".route-metrics strong");
      gsap.from(values, {
        y: 7,
        opacity: 0.25,
        stagger: 0.035,
        duration: 0.32,
        ease: "power3.out",
        clearProps: "opacity,transform",
      });
      const trace = root.querySelector(
        '.suggested [aria-pressed="true"].choose-route polyline',
      );
      if (trace)
        gsap.fromTo(
          trace,
          { strokeDasharray: "1 1", strokeDashoffset: 1 },
          {
            strokeDashoffset: 0,
            duration: 0.74,
            ease: "power2.inOut",
            clearProps: "strokeDasharray,strokeDashoffset",
          },
        );
    });
  }, [selectedId]);
  return planner;
}

export function showSheet(dialog: HTMLDialogElement) {
  return whenMotion(dialog, () => {
    gsap.from(dialog, {
      y: 18,
      scale: 0.974,
      opacity: 0.25,
      duration: 0.28,
      ease: "power3.out",
      clearProps: "opacity,transform",
    });
    const cues = dialog.querySelectorAll("li");
    if (cues.length)
      gsap.from(cues, {
        x: -10,
        opacity: 0,
        stagger: 0.035,
        duration: 0.28,
        ease: "power2.out",
        clearProps: "opacity,transform",
      });
    const elevation = dialog.querySelector(".route-elevation svg");
    if (elevation)
      gsap.fromTo(
        elevation,
        { clipPath: "inset(0 100% 0 0)" },
        {
          clipPath: "inset(0 0% 0 0)",
          duration: 0.65,
          ease: "power2.inOut",
          clearProps: "clipPath",
        },
      );
  });
}

export function useNavigationMotion() {
  const nav = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const root = nav.current;
    const current = root?.querySelector<HTMLElement>("[aria-current]");
    if (!current || !root) return;
    const media = gsap.matchMedia();
    media.add(
      "(min-width:741px) and (prefers-reduced-motion:no-preference)",
      () => {
        const follow = gsap.quickTo(current, "--marker-x", {
          duration: 0.34,
          ease: "power3.out",
        });
        const width = gsap.quickTo(current, "--marker-width", {
          duration: 0.34,
          ease: "power3.out",
        });
        let target = current;
        const moveTo = (link: HTMLElement) => {
          if (link === target) return;
          target = link;
          const from = current.getBoundingClientRect();
          const to = link.getBoundingClientRect();
          follow(to.left - from.left);
          width(to.width / from.width);
        };
        const aim = (event: Event) => {
          if (!(event.target instanceof Element)) return;
          const link = event.target.closest("a");
          // Keep the previous target while crossing the gap between links.
          if (link) moveTo(link);
        };
        const reset = () => moveTo(current);
        const onFocusOut = (event: FocusEvent) => {
          if (
            event.relatedTarget instanceof Node &&
            root.contains(event.relatedTarget)
          )
            return;
          reset();
        };
        root.addEventListener("pointerover", aim);
        root.addEventListener("focusin", aim);
        root.addEventListener("pointerleave", reset);
        root.addEventListener("focusout", onFocusOut);
        return () => {
          root.removeEventListener("pointerover", aim);
          root.removeEventListener("focusin", aim);
          root.removeEventListener("pointerleave", reset);
          root.removeEventListener("focusout", onFocusOut);
        };
      },
    );
    return () => media.revert();
  }, []);
  return nav;
}
