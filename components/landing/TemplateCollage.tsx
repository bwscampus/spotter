"use client";

import { animate } from "motion";
import { useEffect, useRef } from "react";
import { useRunning } from "./useRunning";

// "Upload your own template" (SPEC; Jed's demo): one prep board made of eight
// paper board formats, torn at the edges and overlapping like a collage. One
// piece swaps for another format every 1.4 to 3 s, so it always reads as one
// board. 4x2 on a laptop, 2x4 on a phone. Made-up football players; it's paper,
// not the live board. Drawn straight into the DOM (strings of fixed made-up
// data), playing only while on screen.

type P = { num: number; last: string; pos: string; say: string; stat: string; story: string };
const P = (num: number, last: string, pos: string, say: string, stat: string, story: string): P => ({ num, last, pos, say, stat, story });

const TEAM: Record<"home" | "away", P[]> = {
  home: [
    P(7, "Okafor", "QB", "oh-KAH-for", "2,462 yds", "38 yds from 2,500"),
    P(22, "Tavai", "RB", "tah-VAH-ee", "1,288 yds", "Three straight 100-yd games"),
    P(3, "Oyelowo", "WR", "oh-YEL-oh-wo", "41 rec", "Returns punts"),
    P(88, "Zielinski", "TE", "zeh-LIN-skee", "4 TD", "H-back on 3rd down"),
    P(55, "Nwachukwu", "OL", "nwah-CHOO-koo", "26 pancakes", "Also plays DL on goal line"),
    P(11, "Camacho", "WR", "kah-MAH-cho", "455 yds", "1 TD vs Valley"),
  ],
  away: [
    P(2, "Dupree", "CB", "doo-PRAY", "3 INT", "Shadowed the top WR all year"),
    P(90, "Faleomavaega", "DL", "fah-leh-oh-mah-vah-EN-gah", "9 sacks", "Leads league in TFL"),
    P(44, "Adeyemi", "LB", "ah-deh-YEH-mee", "71 tkl", "Team captain"),
    P(99, "Kovač", "DL", "KOH-vahch", "6 sacks", "Exchange student from Croatia"),
    P(21, "Achuleta", "S", "ah-choo-LEH-tah", "5 INT", "Pick-six in the 2025 rematch"),
    P(9, "Haddad", "LB", "hah-DAHD", "58 tkl", "Calls the defense"),
  ],
};
const COLORS = { home: "#1f2f5c", away: "#c8323b" };

const FORMATS: Record<string, (ps: P[], c: string, team: "home" | "away") => string> = {
  tile: (ps, c) =>
    `<div class="lp-paper lp-fmt-tile" style="--c:${c}"><div class="lp-ft-row">${ps
      .slice(0, 2)
      .map((p) => `<div class="lp-ft"><b>${p.num}</b><span>${p.last}</span><i>${p.say}</i><small>${p.stat}</small></div>`)
      .join("")}</div></div>`,
  card: (ps) =>
    `<div class="lp-paper lp-fmt-card">${ps
      .slice(0, 3)
      .map((p) => `<div class="lp-hc">#${p.num} ${p.last} – ${p.pos}, ${p.stat}</div>`)
      .join("")}<div class="lp-hc">watch #${ps[0].num} on 3rd down!</div></div>`,
  table: (ps, c) =>
    `<div class="lp-paper lp-fmt-table" style="--c:${c}"><table><tr><th>#</th><th>NAME</th><th>POS</th><th>STAT</th></tr>${ps
      .map((p) => `<tr><td>${p.num}</td><td>${p.last}</td><td>${p.pos}</td><td>${p.stat}</td></tr>`)
      .join("")}</table></div>`,
  depth: (ps, c, team) =>
    `<div class="lp-paper lp-fmt-depth" style="--c:${c}"><div class="lp-dh">${team === "home" ? "HARBOR VIEW" : "RIDGECREST"}</div><ol>${ps
      .map((p) => `<li>${p.last} <small>${p.pos} #${p.num}</small></li>`)
      .join("")}</ol></div>`,
  strips: (ps, c) =>
    `<div class="lp-paper lp-fmt-strips" style="--c:${c}">${ps.map((p) => `<div class="lp-sp"><b>${p.num}</b>${p.last} · ${p.pos}</div>`).join("")}</div>`,
  big: (ps, c) =>
    `<div class="lp-paper lp-fmt-big" style="--c:${c}">${ps
      .slice(0, 4)
      .map((p) => `<div class="lp-bg"><b>${p.num}</b><span>${p.last}</span></div>`)
      .join("")}</div>`,
  sticky: (ps) =>
    `<div class="lp-paper lp-fmt-sticky"><div class="lp-st-h">Storylines</div><ul>${ps
      .slice(0, 2)
      .map((p) => `<li>${p.last}: ${p.story}</li>`)
      .join("")}</ul></div>`,
  say: (ps) =>
    `<div class="lp-paper lp-fmt-say">${ps
      .slice(0, 3)
      .map((p) => `<div class="lp-sy"><b>${p.last}</b><i>${p.say}</i></div>`)
      .join("")}</div>`,
};
const KEYS = Object.keys(FORMATS);

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** A torn paper edge: a jagged polygon just inside the piece. */
function tornPath(): string {
  const pts: [number, number][] = [];
  const n = 9;
  const j = () => rnd(0, 2.6);
  for (let i = 0; i <= n; i++) pts.push([(i / n) * 100, j()]);
  for (let i = 1; i <= n; i++) pts.push([100 - j(), (i / n) * 100]);
  for (let i = n - 1; i >= 0; i--) pts.push([(i / n) * 100, 100 - j()]);
  for (let i = n - 1; i >= 1; i--) pts.push([j(), (i / n) * 100]);
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(",")})`;
}

type Layout = { cols: number; rows: number };
type Region = { rc: number; rr: number; layout: Layout; fmt: string; el: HTMLDivElement };

function makePiece(root: HTMLElement, r: Omit<Region, "el">, z: { current: number }): HTMLDivElement {
  const two = r.layout.cols === 2;
  const team: "home" | "away" = two ? (r.rc === 0 ? "home" : "away") : r.rc < 2 ? "home" : "away";
  const pool = TEAM[team];
  const k = two ? r.rr : (r.rc % 2) * 2 + r.rr;
  const ps = [0, 1, 2, 3].map((i) => pool[(k + i) % pool.length]);
  const cw = 100 / r.layout.cols;
  const ch = 100 / r.layout.rows;
  const ox = rnd(0.7, 1.4) * (two ? 1.6 : 1);
  const oy = rnd(1.4, 2.6) * (two ? 0.55 : 1);
  const el = document.createElement("div");
  el.className = "lp-piece";
  Object.assign(el.style, {
    left: `${r.rc * cw - ox}%`,
    top: `${r.rr * ch - oy}%`,
    width: `${cw + ox * 2}%`,
    height: `${ch + oy * 2}%`,
    zIndex: String(++z.current),
  });
  el.innerHTML = FORMATS[r.fmt](ps, COLORS[team], team);
  (el.firstElementChild as HTMLElement).style.clipPath = tornPath();
  const rot = rnd(-1.4, 1.4);
  el.dataset.rot = rot.toFixed(2);
  el.style.transform = `rotate(${rot.toFixed(2)}deg)`;
  root.appendChild(el);
  return el;
}

export function TemplateCollage() {
  const box = useRef<HTMLDivElement | null>(null);
  const running = useRunning(box);
  const regions = useRef<Region[]>([]);
  const z = useRef(10);

  // Lay the pieces out, again whenever the window crosses the phone width.
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const query = window.matchMedia("(max-width: 760px)");

    const layOut = () => {
      const layout = query.matches ? { cols: 2, rows: 4 } : { cols: 4, rows: 2 };
      root.replaceChildren();
      const order = [...KEYS].sort(() => Math.random() - 0.5);
      let i = 0;
      const made: Region[] = [];
      for (let rr = 0; rr < layout.rows; rr++)
        for (let rc = 0; rc < layout.cols; rc++) {
          const r = { rc, rr, layout, fmt: order[i++] };
          made.push({ ...r, el: makePiece(root, r, z) });
        }
      regions.current = made;
    };

    layOut();
    query.addEventListener("change", layOut);
    return () => query.removeEventListener("change", layOut);
  }, []);

  // One piece at a time swaps for another format.
  useEffect(() => {
    const root = box.current;
    if (!running || !root) return;
    let last = -1;
    let timer = 0;
    const swap = () => {
      const list = regions.current;
      if (!list.length) return;
      let ri: number;
      do ri = Math.floor(Math.random() * list.length);
      while (ri === last && list.length > 1);
      last = ri;
      const r = list[ri];
      const used = list.map((x) => x.fmt);
      const options = KEYS.filter((f) => f !== r.fmt).sort((a, b) => used.filter((u) => u === a).length - used.filter((u) => u === b).length);
      const fmt = options[Math.floor(Math.random() * Math.min(3, options.length))];
      const old = r.el;
      const el = makePiece(root, { rc: r.rc, rr: r.rr, layout: r.layout, fmt }, z);
      const rot = Number(el.dataset.rot);
      animate(el, { opacity: [0, 1], y: [-10, 0], rotate: [rot + rnd(-3, 3), rot], scale: [1.035, 1] }, { duration: 0.9, ease: [0.215, 0.61, 0.355, 1] }).then(
        () => old.remove(),
      );
      r.el = el;
      r.fmt = fmt;
    };
    const schedule = () => {
      timer = window.setTimeout(
        () => {
          swap();
          schedule();
        },
        rnd(1400, 3000),
      );
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [running]);

  return (
    <div
      className="frosted rounded-glass p-2 md:p-3.5"
      role="img"
      aria-label="A prep board pieced together from eight different board formats, one piece changing at a time."
    >
      <div data-picture aria-hidden>
        <div className="lp-collage-head">
          <span>Ridgecrest at Harbor View</span>
          <span>Prep board</span>
          <span>Fri 7:00 PM</span>
        </div>
        <div ref={box} className="lp-collage" />
      </div>
    </div>
  );
}
