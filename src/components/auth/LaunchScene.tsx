"use client";

import { useEffect, useRef } from "react";

export type LaunchState = {
  /** Length of the typed email: the engine warms up with it. */
  typed: number;
  /** The password is being typed: the window of the rocket closes. */
  guard: boolean;
  phase: "idle" | "busy" | "in";
  /** Refused sign-ins; at every new one the engine coughs and the rocket drops back. */
  wrong: number;
};

type Puff = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; turn: number; spin: number; pic: number; dark: boolean };

/**
 * The picture of the Super Admin sign-in: a rocket over a sea of clouds at sunrise.
 * Rocket and clouds are pictures rendered for this page (public/login), flame and smoke are drawn on the canvas between them.
 */
export default function LaunchScene({ state }: { state: LaunchState }) {
  const now = useRef(state);
  const box = useRef<HTMLDivElement>(null), rocket = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const back = useRef<HTMLDivElement>(null), front = useRef<HTMLDivElement>(null);
  useEffect(() => { now.current = state; }, [state]);

  useEffect(() => {
    const el = canvas.current!, g = el.getContext("2d"), ship = rocket.current!;
    if (!g) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const smoke = new Image(); smoke.src = "/login/puffs.webp";
    let W = 0, H = 0, frame = 0, last = 0, heat = 0.25, cough = 0, up = 0, speed = 0, seen = now.current.wrong, born = 0;
    let puffs: Puff[] = [];
    let mx = 0, my = 0, px = 0, py = 0; // the layers follow the mouse a little, near ones more

    const paint = (t: number, dt: number) => {
      const n = now.current, tall = ship.offsetHeight, wide = W >= 1024;
      const shake = still ? 0 : (n.phase === "idle" ? 0.25 + heat * 0.5 : 2.2) + cough * 5;
      const lean = wide ? 9 : 6, rad = (lean * Math.PI) / 180;
      const bob = still ? 0 : Math.sin(t * 1.1) * tall * 0.012 * (1 - Math.min(1, up / 200));
      const sx = up * Math.sin(rad) + px * 14 + Math.sin(t * 61) * shake * 0.5, sy = -up * Math.cos(rad) + py * 8 + bob + cough * tall * 0.05 + Math.cos(t * 53) * shake * 0.5;
      ship.style.transform = `translate(${sx}px, ${sy}px) rotate(${lean + cough * Math.sin(t * 24) * 2.5}deg)`;
      if (back.current) back.current.style.transform = `translate(${px * -6}px, ${py * -4 + Math.min(up * 0.05, 40)}px)`;
      if (front.current) front.current.style.transform = `translate(${px * -20}px, ${py * -12 + Math.min(up * 0.12, 90)}px)`;

      // the end of the engine, on the canvas
      const cx = ship.offsetLeft + ship.offsetWidth / 2, cy = ship.offsetTop + tall / 2;
      const ex = cx + sx - Math.sin(rad) * tall * 0.385, ey = cy + sy + Math.cos(rad) * tall * 0.385;
      g.clearRect(0, 0, W, H);

      const power = Math.max(0, heat - cough * 1.2);
      born += dt * (n.phase === "in" ? 95 : 7 + power * 20);
      while (born >= 1 && puffs.length < 170) {
        born--;
        const drop = tall * (0.16 + power * 0.2), side = Math.random() - 0.5;
        puffs.push({
          x: ex - Math.sin(rad) * drop + side * tall * 0.05, y: ey + Math.cos(rad) * drop,
          vx: side * tall * (0.28 + power * 0.35), vy: tall * (0.05 + Math.random() * 0.08), age: 0, life: 2.4 + Math.random() * 1.8,
          size: tall * (0.10 + Math.random() * 0.07) * (n.phase === "in" ? 1.7 : 1), turn: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.5, pic: Math.floor(Math.random() * 4), dark: cough > 0.3,
        });
      }
      if (smoke.complete && smoke.naturalWidth) {
        const cell = smoke.naturalHeight;
        for (const p of puffs) {
          p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 0.7; p.vy *= 1 - dt * 1.4; p.turn += p.spin * dt;
          const k = p.age / p.life, s = p.size * (0.7 + 2.3 * Math.sqrt(Math.max(0, k)));
          if (k >= 1) continue;
          g.save(); g.translate(p.x, p.y); g.rotate(p.turn * 0.35); // little turning: the light comes from one side
          g.globalAlpha = Math.min(1, p.age * 5) * (1 - k) ** 1.2 * 0.92;
          if (p.dark) g.filter = "brightness(0.45)";
          g.drawImage(smoke, p.pic * cell, 0, cell, cell, -s, -s, 2 * s, 2 * s);
          g.restore();
        }
        puffs = puffs.filter((p) => p.age < p.life);
      }

      // flame: a wide glow, then three cones, the inner ones shorter and whiter
      if (power > 0.02) {
        const long = tall * (0.10 + power * 0.30) * (still ? 1 : 0.93 + 0.07 * Math.sin(t * 47) + 0.05 * Math.sin(t * 83));
        g.save(); g.translate(ex, ey); g.rotate(rad); g.globalCompositeOperation = "lighter";
        const halo = g.createRadialGradient(0, long * 0.5, 0, 0, long * 0.5, tall * (0.22 + power * 0.34));
        halo.addColorStop(0, `rgba(255,170,80,${0.38 + power * 0.4})`); halo.addColorStop(0.4, `rgba(255,110,50,${0.10 + power * 0.14})`); halo.addColorStop(1, "rgba(255,90,40,0)");
        g.fillStyle = halo; g.fillRect(-tall, -tall, tall * 2, tall * 2);
        g.filter = `blur(${tall * 0.007}px)`;
        for (const [w, l, c] of [[0.064, 1, "255,96,32"], [0.046, 0.76, "255,176,64"], [0.027, 0.5, "255,246,214"]] as const) {
          const f = g.createLinearGradient(0, 0, 0, long * l);
          f.addColorStop(0, `rgba(${c},.95)`); f.addColorStop(0.55, `rgba(${c},.6)`); f.addColorStop(1, `rgba(${c},0)`);
          g.fillStyle = f; g.beginPath(); g.moveTo(-tall * w, 0);
          g.bezierCurveTo(-tall * w * 1.35, long * l * 0.35, -tall * w * 0.5, long * l * 0.7, 0, long * l);
          g.bezierCurveTo(tall * w * 0.5, long * l * 0.7, tall * w * 1.35, long * l * 0.35, tall * w, 0); g.fill();
        }
        g.restore();
      }
      box.current?.style.setProperty("--fire", String(Math.min(1, power)));
    };

    const move = (ms: number) => {
      const dt = Math.min(0.05, (ms - last) / 1000 || 0); last = ms;
      const n = now.current, to = (v: number, goal: number, rate: number) => v + (goal - v) * Math.min(1, dt * rate);
      if (n.wrong !== seen) { seen = n.wrong; cough = 1; }
      cough = Math.max(0, cough - dt * 1.1);
      heat = to(heat, n.phase === "in" ? 1.35 : n.phase === "busy" ? 0.85 : 0.22 + Math.min(n.typed, 20) * 0.017, 4);
      if (n.phase === "in" && !still) { speed += dt * H * 1.9; up += speed * dt; }
      px = to(px, mx, 2.5); py = to(py, my, 2.5);
      paint(still ? 0 : ms / 1000, still ? 0 : dt);
      frame = requestAnimationFrame(move);
    };
    const size = () => {
      const k = Math.min(1.5, window.devicePixelRatio || 1);
      W = el.clientWidth; H = el.clientHeight; el.width = W * k; el.height = H * k; g.setTransform(k, 0, 0, k, 0, 0);
      puffs = []; // the rocket stands somewhere else now
      paint(0, 0);
    };
    const mouse = (e: PointerEvent) => { if (e.pointerType === "mouse" && !still) { mx = (e.clientX / window.innerWidth) * 2 - 1; my = (e.clientY / window.innerHeight) * 2 - 1; } };
    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);
    window.addEventListener("pointermove", mouse);
    frame = requestAnimationFrame(move);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); window.removeEventListener("pointermove", mouse); };
  }, []);

  return (
    <div ref={box} aria-hidden="true" className="sa-scene pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="sa-stars" />
      <div className="sa-sun" />
      <div ref={back} className="sa-back"><div className="sa-drift" /></div>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <div ref={rocket} className="sa-rocket">
        <span className={`sa-window ${state.guard ? "sa-shut" : ""}`} />
      </div>
      <div ref={front} className="sa-front"><div className="sa-drift" /></div>
    </div>
  );
}
