"use client";

import { useEffect, useRef } from "react";

export type GlobeState = {
  /** How many of the school lights are on, 0 to 1. */
  lit: number;
  /** The password is being typed: a ring closes around the world. */
  guard: boolean;
  phase: "idle" | "busy" | "in";
  /** Refused sign-ins; every new one flashes red. */
  wrong: number;
};

type V = [number, number, number];
const TILT = 0.38;

// Always the same world: the "random" numbers come from a fixed start
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const waves = Array.from({ length: 7 }, () => [rnd() * 8 - 4, rnd() * 8 - 4, rnd() * 8 - 4, rnd() * 6.28]);
const land = ([x, y, z]: V) => waves.reduce((s, [a, b, c, d]) => s + Math.sin(a * x + b * y + c * z + d), 0) > 0.35;

const DOTS: { v: V; land: boolean }[] = Array.from({ length: 6400 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 6400, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  const v: V = [Math.cos(a) * r, y, Math.sin(a) * r];
  return { v, land: land(v) };
});
const SCHOOLS = DOTS.filter((d) => d.land && Math.abs(d.v[1]) < 0.75).filter((_, i) => i % 34 === 5).map((d) => ({ v: d.v, at: rnd(), beat: rnd() * 6.28 }));
const STARS = Array.from({ length: 170 }, () => [rnd(), rnd(), rnd() * 1.1 + 0.3, rnd() * 6.28]);

/** The night world behind the Super Admin sign-in. Every gold light is a school, its line runs to the logo in the middle. */
export default function NightGlobe({ state }: { state: GlobeState }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef(state);
  useEffect(() => { now.current = state; }, [state]);

  useEffect(() => {
    const el = canvas.current!, g = el.getContext("2d");
    if (!g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, frame = 0, last = 0, turn = 0.6, speed = 0.07, lit = 0, guard = 0, zoom = 1, red = 0, seen = now.current.wrong;

    const paint = (t: number) => {
      const wide = W >= 1024;
      const R = (wide ? Math.min(W * 0.27, H * 0.44) : 128) * zoom;
      const X = wide ? W * 0.31 : W / 2, Y = wide ? H * 0.76 : 188;
      const glow = (x: number, y: number, r0: number, r1: number, stops: [number, string][]) => {
        const f = g.createRadialGradient(x, y, r0, x, y, r1);
        stops.forEach(([at, c]) => f.addColorStop(at, c));
        return f;
      };
      g.clearRect(0, 0, W, H);
      for (const [x, y, r, b] of STARS) {
        g.globalAlpha = 0.35 + 0.35 * Math.sin(t * 0.9 + b);
        g.fillStyle = "#dbe4ff"; g.beginPath(); g.arc(x * W, y * H, r, 0, 7); g.fill();
      }
      g.globalAlpha = 1;

      // air around the world, brighter where the sun is about to rise
      g.fillStyle = glow(X, Y, R * 0.92, R * 1.5, [[0, "rgba(99,102,241,.50)"], [0.28, "rgba(79,70,229,.17)"], [1, "rgba(49,46,129,0)"]]);
      g.fillRect(0, 0, W, H);
      g.fillStyle = glow(X - R * 0.72, Y - R * 0.72, 0, R * 0.95, [[0, "rgba(253,224,171,.34)"], [0.4, "rgba(165,180,252,.15)"], [1, "rgba(99,102,241,0)"]]);
      g.fillRect(0, 0, W, H);

      // the ball: light from the upper left, night on the rest, a thin bright edge
      g.save(); g.beginPath(); g.arc(X, Y, R, 0, 7); g.clip();
      g.fillStyle = glow(X - R * 0.6, Y - R * 0.66, R * 0.05, R * 1.85, [[0, "#4c57c9"], [0.28, "#262f86"], [0.6, "#111542"], [1, "#050719"]]);
      g.fillRect(X - R, Y - R, 2 * R, 2 * R);
      const c = Math.cos(turn), s = Math.sin(turn), ct = Math.cos(TILT), st = Math.sin(TILT);
      const spin = ([x, y, z]: V): V => { const a = x * c + z * s, b = z * c - x * s; return [a, y * ct - b * st, y * st + b * ct]; };
      for (const d of DOTS) {
        const [x, y, z] = spin(d.v);
        if (z < 0.03) continue;
        const sun = Math.max(0, -x * 0.6 + y * 0.62 + z * 0.35);
        g.globalAlpha = d.land ? 0.24 + 0.7 * sun + 0.16 * z : 0.05 + 0.1 * sun;
        g.fillStyle = d.land ? "#b4c0ff" : "#7d8cf0";
        const q = (d.land ? 0.0092 : 0.005) * R * (0.45 + 0.55 * z);
        g.fillRect(X + x * R - q / 2, Y - y * R - q / 2, q, q);
      }
      g.globalAlpha = 1;
      g.fillStyle = glow(X, Y, R * 0.8, R, [[0, "rgba(129,140,248,0)"], [0.75, "rgba(129,140,248,.13)"], [1, "rgba(199,210,254,.55)"]]);
      g.fillRect(X - R, Y - R, 2 * R, 2 * R);
      g.restore();

      // schools and their lines to the logo
      g.lineCap = "round";
      for (const k of SCHOOLS) {
        const [x, y, z] = spin(k.v), on = Math.min(1, Math.max(0, (lit - k.at) * 8));
        if (z < 0.08 || on <= 0) continue;
        const px = X + x * R, py = Y - y * R, near = Math.min(1, (z - 0.08) * 3) * on, beat = 0.75 + 0.25 * Math.sin(t * 2 + k.beat);
        const lx = (px + X) / 2 + x * R * 0.24, ly = (py + Y) / 2 - y * R * 0.24 - R * 0.13;
        g.globalAlpha = near * 0.42; g.strokeStyle = "#fcd34d"; g.lineWidth = Math.max(0.7, R * 0.0032);
        g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(lx, ly, X, Y); g.stroke();
        const p = (t * (now.current.phase === "idle" ? 0.32 : 1) + k.beat) % 1, o = 1 - p;
        g.globalAlpha = near * Math.sin(p * 3.14); g.fillStyle = "#fff7da";
        g.beginPath(); g.arc(o * o * px + 2 * o * p * lx + p * p * X, o * o * py + 2 * o * p * ly + p * p * Y, R * 0.0085, 0, 7); g.fill();
        const r = R * 0.052 * beat;
        g.globalAlpha = near; g.fillStyle = glow(px, py, 0, r, [[0, "#fffbe6"], [0.2, "rgba(252,211,77,.95)"], [0.5, "rgba(245,158,11,.32)"], [1, "rgba(245,158,11,0)"]]);
        g.fillRect(px - r, py - r, 2 * r, 2 * r);
      }
      g.globalAlpha = 1;

      if (guard > 0.01 || red > 0.01) {
        const all = Math.max(guard, red);
        g.globalAlpha = 0.9 * all; g.strokeStyle = red > 0.05 ? "#fb7185" : "#a5b4fc"; g.shadowColor = g.strokeStyle; g.shadowBlur = 18; g.lineWidth = Math.max(1.5, R * 0.007);
        for (const side of [0, Math.PI]) { g.beginPath(); g.arc(X, Y, R * 1.075, side - 1.57 - all * 1.5, side - 1.57 + all * 1.5); g.stroke(); }
        g.shadowBlur = 0; g.globalAlpha = 1;
      }
      el.parentElement!.style.setProperty("--gx", `${X}px`); el.parentElement!.style.setProperty("--gy", `${Y}px`);
    };

    const move = (ms: number) => {
      const dt = Math.min(0.05, (ms - last) / 1000 || 0); last = ms;
      const n = now.current, to = (v: number, goal: number, rate: number) => v + (goal - v) * Math.min(1, dt * rate);
      if (n.wrong !== seen) { seen = n.wrong; red = 1; }
      speed = to(speed, still ? 0 : n.phase === "in" ? 2.4 : n.phase === "busy" ? 0.8 : 0.07, 2.5);
      turn += speed * dt;
      lit = to(lit, n.phase === "idle" ? n.lit : 1, 2.2); guard = to(guard, n.guard || n.phase !== "idle" ? 1 : 0, 5); red = Math.max(0, red - dt * 0.9);
      zoom = to(zoom, n.phase === "in" && !still ? 2.7 : 1, 2.2);
      paint(still ? 0 : ms / 1000);
      frame = requestAnimationFrame(move);
    };
    const size = () => {
      const k = Math.min(2, window.devicePixelRatio || 1);
      W = el.clientWidth; H = el.clientHeight; el.width = W * k; el.height = H * k; g.setTransform(k, 0, 0, k, 0, 0);
      paint(0);
    };
    lit = now.current.lit;
    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);
    frame = requestAnimationFrame(move);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
}
