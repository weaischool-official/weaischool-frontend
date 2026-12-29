"use client";

import { useEffect, useRef } from "react";

export type LaunchState = {
  /** Length of the typed email: the engine warms up with it. */
  typed: number;
  /** The password is being typed: the window of the rocket closes. */
  guard: boolean;
  phase: "idle" | "busy" | "in";
  /** Refused sign-ins; at every new one the engine coughs and the rocket shakes. */
  wrong: number;
};

type Puff = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; turn: number; pic: number; dark: number };

/**
 * The picture of the Super Admin sign-in: a rocket over a sea of clouds at sunrise.
 * Everything that moves is a finished picture moved by CSS transforms (globals.css, .sa-*), so it stays smooth while
 * the page is busy. Only the smoke is drawn here, frame by frame, from one small picture (4 puffs, and the same 4 dark).
 */
export default function LaunchScene({ state }: { state: LaunchState }) {
  const { typed, guard, phase, wrong } = state;
  const now = useRef(state);
  const box = useRef<HTMLDivElement>(null), nozzle = useRef<HTMLSpanElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => { now.current = state; }, [state]);

  useEffect(() => {
    const el = canvas.current!, scene = box.current!, g = el.getContext("2d");
    if (!g || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const smoke = new Image(); smoke.src = "/login/smoke.webp";
    const K = 0.75; // smoke is soft: fewer pixels look the same
    let W = 0, H = 0, unit = 0, frame = 0, last = 0, born = 0, seen = now.current.wrong, cough = 0;
    let puffs: Puff[] = [];

    const draw = (ms: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (ms - last) / 1000 || 0); last = ms;
      const n = now.current, busy = n.phase !== "idle";
      if (n.wrong !== seen) { seen = n.wrong; cough = 0.9; }
      cough = Math.max(0, cough - dt);
      const tip = nozzle.current!.getBoundingClientRect(), page = el.getBoundingClientRect(); // the page can be scrolled
      const at = { left: tip.left - page.left, top: tip.top - page.top };
      born += dt * (n.phase === "in" ? 70 : busy ? 26 : 13);
      while (born >= 1) {
        born--;
        if (at.top < -unit * 0.4 || puffs.length > 90) continue;
        const side = Math.random() - 0.5;
        puffs.push({
          x: at.left + side * unit * 0.05, y: at.top + unit * (busy ? 0.3 : 0.18), vx: side * unit * (busy ? 0.6 : 0.36), vy: unit * (0.05 + Math.random() * 0.08),
          age: 0, life: 2.2 + Math.random() * 1.6, size: unit * (0.11 + Math.random() * 0.07) * (n.phase === "in" ? 1.6 : 1),
          turn: Math.random() * 6.28, pic: Math.floor(Math.random() * 4), dark: cough > 0 ? 1 : 0,
        });
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height);
      if (!smoke.naturalWidth) return;
      const cell = smoke.naturalWidth / 4;
      for (const p of puffs) {
        p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 0.7; p.vy *= 1 - dt * 1.4;
        const k = Math.min(1, p.age / p.life), s = p.size * (0.7 + 2.3 * Math.sqrt(k)), c = Math.cos(p.turn) * K, d = Math.sin(p.turn) * K;
        g.globalAlpha = Math.min(1, p.age * 5) * (1 - k) * 0.92;
        g.setTransform(c, d, -d, c, p.x * K, p.y * K);
        g.drawImage(smoke, p.pic * cell, p.dark * cell, cell, cell, -s, -s, 2 * s, 2 * s);
      }
      puffs = puffs.filter((p) => p.age < p.life);
    };
    const size = () => {
      W = el.clientWidth; H = el.clientHeight; el.width = W * K; el.height = H * K;
      unit = scene.querySelector<HTMLElement>(".sa-rocket")!.offsetHeight;
      puffs = []; // the rocket stands somewhere else now
    };
    // the layers follow the mouse a little, near ones more
    const mouse = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const x = (e.clientX / window.innerWidth) * 2 - 1, y = (e.clientY / window.innerHeight) * 2 - 1;
      scene.querySelectorAll<HTMLElement>("[data-depth]").forEach((l) => { l.style.translate = `${x * Number(l.dataset.depth)}px ${y * Number(l.dataset.depth) * 0.6}px`; });
    };
    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);
    window.addEventListener("pointermove", mouse);
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); window.removeEventListener("pointermove", mouse); };
  }, []);

  const power = phase === "in" ? 1.5 : phase === "busy" ? 1 : 0.42 + Math.min(typed, 20) * 0.016;
  return (
    <div ref={box} aria-hidden="true" className="sa-scene pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="sa-stars" />
      <div className="sa-sun" />
      <div data-depth="-6" className="sa-back"><div className="sa-drift" /></div>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <div data-depth="12" className="sa-rocket">
        <div className={`sa-ship ${phase === "in" ? "sa-launch" : phase === "busy" ? "sa-rumble" : ""}`}>
          <div key={wrong} className={wrong ? "sa-cough" : "sa-still"}>
            <span ref={nozzle} className="sa-nozzle" />
            <div className="sa-power" style={{ transform: `scale(${0.8 + power * 0.2}, ${power})` }}><i className="sa-halo" /><i className="sa-flame" /></div>
            <div className="sa-body"><span className={`sa-window ${guard ? "sa-shut" : ""}`} /></div>
          </div>
        </div>
      </div>
      <div data-depth="-20" className="sa-front"><div className="sa-drift" /></div>
    </div>
  );
}
