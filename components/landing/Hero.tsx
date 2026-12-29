"use client";

import { animate, type AnimationPlaybackControls } from "motion";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { camera, cameraTransform, LAPTOP_QUAD, matrix3d, quadMatrix } from "@/lib/landing/camera";
import { BOARD_W } from "./BoardCanvas";
import { PracticeBoard } from "./PracticeBoard";
import { useOnScreen, usePageVisible, useReducedMotion } from "./useRunning";

// =============================================================================
// The landing page's opening (Jed's demo, Dec 3, chosen over the spec's first
// version). The press box fades in looking out the window, then one smooth
// zoom-out, no shakes, while the window's blur deepens and the headset slides
// onto the desk from the left. Then the words rise in on frosted glass. The
// window view crossfades between five sports, 2.8 s each; the booth stays put.
// The laptop shows the real live board with the practice teams, tiles opening
// as names are said. Everything pauses when the tab is hidden or the hero is
// scrolled away; with reduced motion the finished frame shows at once.
// =============================================================================

const SPORTS = ["football", "basketball", "hockey", "volleyball", "baseball"] as const;
const SPORT_S = 2.8;
const SWAP_S = 0.9;
const ZOOM_FROM = 1.62;
const BLUR_FROM = 3.8;
const BLUR_TO = 7.6;
const HEADSET_FROM = -620;
/** The opening's length against the demo's (Jed, Dec 9: 0.6x as long). Scales its tweens and delays, not the sport loop. */
const INTRO_PACE = 0.6;
/** How long the demo's opening took, in ms, before INTRO_PACE. */
const DEMO_INTRO_MS = 4800;

type Bezier = [number, number, number, number];
// The demo's GSAP curves as cubic Béziers.
const sineOut: Bezier = [0.61, 1, 0.88, 1];
const sineInOut: Bezier = [0.37, 0, 0.63, 1];
const power3Out: Bezier = [0.215, 0.61, 0.355, 1];
const power2InOut: Bezier = [0.455, 0.03, 0.515, 0.955];

/** The board's 800x500 box on the laptop screen: 1280x800 scaled down, then put in perspective. */
const SCREEN_TRANSFORM = matrix3d(quadMatrix(800, 500, LAPTOP_QUAD));
const BOARD_SCALE = 800 / BOARD_W;

const isPhone = () => window.matchMedia("(max-width: 760px)").matches;
/** Where the camera settles: the laptop stays in view on a phone. */
const focus = () => (isPhone() ? { fx: 0.72, fy: 0.56 } : { fx: 0.52, fy: 0.5 });

function Picture({ name, className, priority = false, alt = "" }: { name: string; className?: string; priority?: boolean; alt?: string }) {
  return (
    <picture>
      <source type="image/avif" srcSet={`/landing/${name}-768.avif 768w, /landing/${name}.avif 1280w`} sizes="100vw" />
      <img
        src={`/landing/${name}.webp`}
        srcSet={`/landing/${name}-768.webp 768w, /landing/${name}.webp 1280w`}
        sizes="100vw"
        alt={alt}
        width={1280}
        height={720}
        className={className}
        decoding="async"
        fetchPriority={priority ? "high" : undefined}
      />
    </picture>
  );
}

export function Hero({ children }: { children: ReactNode }) {
  const hero = useRef<HTMLElement | null>(null);
  const cam = useRef<HTMLDivElement | null>(null);
  const views = useRef<(HTMLDivElement | null)[]>([]);
  const viewsBox = useRef<HTMLDivElement | null>(null);
  const headset = useRef<HTMLImageElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);

  const reduced = useReducedMotion();
  const onScreen = useOnScreen(hero);
  const pageVisible = usePageVisible();

  // The camera's state; render() writes it to the DOM (no React render per frame).
  const state = useRef({ opacity: 0, zoom: ZOOM_FROM, blur: BLUR_FROM, headsetX: HEADSET_FROM });
  const introDone = useRef(false);

  const render = useRef(() => {
    const el = hero.current;
    if (!el || !cam.current) return;
    const st = state.current;
    const f = focus();
    cam.current.style.transform = cameraTransform(camera(el.clientWidth, el.clientHeight, f.fx, f.fy, st.zoom));
    cam.current.style.opacity = String(st.opacity);
    if (headset.current) headset.current.style.transform = `translate3d(${st.headsetX.toFixed(1)}px,0,0)`;
    viewsBox.current?.style.setProperty("--view-blur", `${st.blur.toFixed(2)}px`);
  });

  // First frame before paint, and on every resize.
  useLayoutEffect(() => {
    const draw = render.current;
    draw();
    const observer = new ResizeObserver(() => draw());
    if (hero.current) observer.observe(hero.current);
    return () => observer.disconnect();
  }, []);

  // The intro: once per visit. Reduced motion shows where it ends.
  useEffect(() => {
    const st = state.current;
    const draw = render.current;
    const words = [panel.current, ...(panel.current?.querySelectorAll<HTMLElement>("[data-rise]") ?? [])].filter((el): el is HTMLElement => Boolean(el));

    Object.assign(st, { opacity: 0, zoom: ZOOM_FROM, blur: BLUR_FROM, headsetX: HEADSET_FROM });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      Object.assign(st, { opacity: 1, zoom: 1, blur: BLUR_TO, headsetX: 0 });
      draw();
      for (const el of words) el.style.opacity = "1";
      introDone.current = true;
      return;
    }

    const tween = (key: keyof typeof st, to: number, duration: number, delay: number, ease: Bezier) =>
      animate(st[key], to, {
        duration: duration * INTRO_PACE,
        delay: delay * INTRO_PACE,
        ease,
        onUpdate: (v) => {
          st[key] = v;
          draw();
        },
      });
    const runs: AnimationPlaybackControls[] = [
      tween("opacity", 1, 0.55, 0, sineOut),
      tween("zoom", 1, 4.5, 0.12, sineInOut),
      tween("blur", BLUR_TO, 4.5, 0.12, sineInOut),
      tween("headsetX", 0, 1.65, 1.9, power3Out),
    ];
    // The words: the glass first, then each line a little after the one before.
    const [glass, ...lines] = words;
    if (glass) runs.push(animate(glass, { opacity: [0, 1], y: [16, 0] }, { duration: 0.9 * INTRO_PACE, delay: 3.65 * INTRO_PACE, ease: power3Out }));
    lines.forEach((el, i) =>
      runs.push(animate(el, { opacity: [0, 1], y: [14, 0] }, { duration: 0.8 * INTRO_PACE, delay: (3.85 + i * 0.22) * INTRO_PACE, ease: power3Out })),
    );
    // Done when the tweens are, not by the clock: in a hidden tab they pause.
    let alive = true;
    void Promise.all(runs).then(() => {
      if (alive) introDone.current = true;
    });
    return () => {
      alive = false;
      for (const run of runs) run.stop();
    };
  }, []);

  // The sport loop: only the window view changes, while the hero is on screen and the tab is showing.
  const current = useRef(0);
  const looping = onScreen && pageVisible && !reduced;
  useEffect(() => {
    if (!looping) return;
    let timer = 0;
    const next = () => {
      if (!introDone.current) {
        timer = window.setTimeout(next, 500);
        return;
      }
      const from = views.current[current.current];
      current.current = (current.current + 1) % SPORTS.length;
      const to = views.current[current.current];
      if (from && to) {
        views.current.forEach((v) => {
          if (v) v.style.zIndex = v === to ? "3" : v === from ? "2" : "1";
        });
        animate(to, { opacity: [0, 1], x: [70, 0] }, { duration: SWAP_S, ease: power2InOut }).then(() => {
          views.current.forEach((v) => {
            if (v && v !== to) {
              v.style.opacity = "0";
              v.style.transform = "";
            }
          });
        });
        animate(from, { x: [0, -40] }, { duration: SWAP_S, ease: power2InOut });
      }
      timer = window.setTimeout(next, SPORT_S * 1000);
    };
    // The first swap waits for the intro to finish.
    const wait = introDone.current ? SPORT_S * 1000 : DEMO_INTRO_MS * INTRO_PACE + (SPORT_S - SWAP_S + 0.6) * 1000;
    timer = window.setTimeout(next, wait);
    return () => window.clearTimeout(timer);
  }, [looping]);

  return (
    <section ref={hero} className="lp-hero" aria-labelledby="hero-title">
      <div className="lp-stage">
        <div ref={cam} className="lp-cam">
          <div ref={viewsBox} className="lp-views">
            {SPORTS.map((sport, i) => (
              <div
                key={sport}
                ref={(el) => {
                  views.current[i] = el;
                }}
                className="lp-view"
                style={{ opacity: i === 0 ? 1 : 0, zIndex: i === 0 ? 2 : 1 }}
              >
                <Picture name={`view-${sport}`} priority={i === 0} />
              </div>
            ))}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 1280x720 camera layer */}
          <img
            className="lp-frame"
            src="/landing/frame.webp"
            srcSet="/landing/frame-768.webp 768w, /landing/frame.webp 1280w"
            sizes="100vw"
            alt="A high school press box at sunset, with a laptop running StatCast's live board"
            width={1280}
            height={720}
            fetchPriority="high"
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- slides in on the camera layer */}
          <img ref={headset} className="lp-headset" src="/landing/headset.webp" alt="" width={386} height={200} />
          <div className="lp-screen" style={{ transform: SCREEN_TRANSFORM }}>
            <div className="origin-top-left" style={{ transform: `scale(${BOARD_SCALE})` }}>
              <PracticeBoard running={onScreen && pageVisible && !reduced} still={reduced} start={0} />
            </div>
          </div>
        </div>
        <div className="lp-grain" aria-hidden />
        <div className="lp-shade" aria-hidden />
      </div>
      <div className="lp-hero-text">
        <div
          ref={panel}
          className={`lp-hero-panel frosted-strong max-w-[760px] rounded-glass px-6 py-6 text-center shadow-[0_30px_70px_-30px_rgb(7_20_40/0.6)] md:px-10 md:py-8`}
        >
          {children}
        </div>
      </div>
    </section>
  );
}
