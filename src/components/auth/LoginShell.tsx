"use client";

import { useEffect, useRef, useState } from "react";
import LoginArt, { OwlMood } from "./LoginArt";

// The colour is a sheet between two wavy edges. To change sides it first runs over the whole card, then lets go of the other half.
const ROWS = [0, 100, 200, 300, 400, 500, 600];
const WAVE = [-70, -4, 46, 28, -30, -44, 6]; // how far the edge is from the middle, row by row
const LATE = [0.1, 0.02, 0, 0.12, 0.2, 0.08, 0.16]; // the rows start one after the other, that is what makes it look liquid
const MID = 500, WIDE = 1000, MS = 950;

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2);

/** A smooth line through one x per row (Catmull-Rom as Bézier curves), down or up the card. */
function line(xs: number[], up = false) {
  const p = ROWS.map((y, i) => [xs[i], y]);
  if (up) p.reverse();
  let d = `${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += ` C${b[0] + (c[0] - a[0]) / 6} ${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6} ${c[1] - (e[1] - b[1]) / 6} ${c[0]} ${c[1]}`;
  }
  return d;
}

/** `at` 0: colour on the left half, 1: on the right half. */
function sheet(at: number) {
  const left = ROWS.map((_, i) => ease((at - 0.35 - LATE[i]) / 0.45) * (MID - WAVE[i] + 60) - 60);
  const right = ROWS.map((_, i) => MID + WAVE[i] + ease((at - LATE[i]) / 0.45) * (WIDE + 60 - MID - WAVE[i]));
  return `M${line(right)} L${line(left, true)}Z`;
}

/**
 * The card of both sign-in pages: the form on white, the school and its owl on the colour.
 * When `flip` changes, the colour flows to the other side and the form changes place. What is typed stays.
 */
export default function LoginShell({ flip, night, name, title, sub, wrong = 0, footer, children }: {
  flip: boolean; night?: boolean; name: string; title: string; sub: string; wrong?: number; footer: React.ReactNode; children: React.ReactNode;
}) {
  const path = useRef<SVGPathElement>(null);
  const at = useRef(flip ? 1 : 0);
  const panel = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState(flip); // where form and picture stand; follows `flip` while the colour covers the card
  const [mood, setMood] = useState<OwlMood>("idle");
  const [typed, setTyped] = useState(0);
  const [first] = useState(() => sheet(flip ? 1 : 0)); // later shapes are written straight to the path, a new render must not undo them
  const moving = side !== flip;

  useEffect(() => {
    const from = at.current, to = flip ? 1 : 0;
    if (from === to) return;
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      at.current = from + (to - from) * Math.min(1, Math.max(0, now - start) / MS);
      path.current?.setAttribute("d", sheet(at.current));
      if (at.current !== to) frame = requestAnimationFrame(step);
    };
    if (!quick) frame = requestAnimationFrame(step);
    const half = setTimeout(() => setSide(flip), quick ? 0 : MS * 0.5);
    const end = setTimeout(() => { at.current = to; path.current?.setAttribute("d", sheet(to)); }, quick ? 0 : MS + 60); // also when the tab draws no frames
    return () => { cancelAnimationFrame(frame); clearTimeout(half); clearTimeout(end); };
  }, [flip]);

  // The owl watches the email being typed and does not look at the password. Read after React has put the change on the page.
  const look = () => setTimeout(() => {
    const now = document.activeElement;
    const box = now && panel.current?.contains(now) ? now : null;
    const field = box?.matches("input") ? (box as HTMLInputElement) : box?.parentElement?.querySelector<HTMLInputElement>("input[autocomplete$='password']");
    const secret = field?.autocomplete.endsWith("password");
    setMood(!field ? "idle" : !secret ? "watch" : field.type === "password" ? "hide" : "peek");
    setTyped(field && !secret ? field.value.length : 0);
  }, 0);

  return (
    <div className={`relative grid min-h-screen place-items-center overflow-hidden p-4 lg:p-8 ${night ? "bg-[#1e1b4b]" : "bg-[#4338ca]"}`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -right-32 -top-48 h-[34rem] w-[34rem] rounded-full bg-white/6" />
        <div className="absolute -bottom-60 -left-40 h-[38rem] w-[38rem] rounded-full bg-white/5" />
        {["left-[6%] top-[18%] h-6 w-6", "left-[14%] bottom-[12%] h-10 w-10", "right-[5%] top-[42%] h-14 w-14", "right-[16%] bottom-[7%] h-5 w-5", "left-[46%] top-[5%] h-4 w-4"].map((c, i) => (
          <div key={c} className={`login-float absolute rounded-full bg-white/10 ${c}`} style={{ animationDelay: `${i * -1.7}s` }} />
        ))}
      </div>

      <main className="relative w-full max-w-md overflow-hidden rounded-[2rem] bg-white shadow-2xl shadow-black/30 lg:min-h-[39rem] lg:max-w-[64rem]">
        <svg aria-hidden="true" viewBox="0 0 1000 600" preserveAspectRatio="none" className="absolute inset-0 hidden h-full w-full lg:block">
          <defs>
            <linearGradient id="login-ink" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={night ? "#312e81" : "#6366f1"} />
              <stop offset="1" stopColor={night ? "#1e1b4b" : "#4338ca"} />
            </linearGradient>
          </defs>
          <path ref={path} d={first} fill="url(#login-ink)" />
        </svg>

        <div className={`relative h-52 overflow-hidden transition-opacity duration-200 sm:h-60 lg:absolute lg:inset-y-0 lg:h-auto lg:w-[47%] ${side ? "lg:right-0" : "lg:left-0"} ${moving ? "lg:opacity-0" : ""} ${night ? "bg-[#312e81]" : "bg-[#5b5ef0]"} lg:bg-transparent`}>
          <LoginArt night={night} mood={mood} typed={typed} shake={wrong} />
          <svg aria-hidden="true" viewBox="0 0 400 30" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-px h-6 w-full lg:hidden">
            <path d="M0 14 C70 34 130 30 200 14 C270 -2 330 2 400 18 V30 H0Z" fill="#fff" />
          </svg>
        </div>

        <div ref={panel} onFocus={look} onBlur={look} onInput={look} onClick={look}
          className={`relative flex flex-col justify-center px-6 pb-7 pt-4 sm:px-10 lg:min-h-[39rem] lg:w-[46%] lg:px-12 lg:py-10 ${side ? "" : "lg:ml-auto"} ${moving ? "lg:opacity-0" : "transition-opacity duration-300"}
            [&_[data-slot=input]]:h-11 [&_[data-slot=input]]:rounded-xl [&_button[type=submit]]:h-11 [&_button[type=submit]]:rounded-xl`}>
          <p className="text-sm font-semibold text-indigo-700">{name}</p>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-slate-900 lg:text-3xl">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-slate-500">{sub}</p>
          {children}
          <p className="mt-6 text-center text-xs text-slate-500">{footer}</p>
        </div>
      </main>
    </div>
  );
}
