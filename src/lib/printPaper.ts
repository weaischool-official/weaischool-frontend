// Prints one of our papers (bill, receipt, slip): the real paper rolls out of a printer, then the browser's print window opens,
// and when that closes the paper tears off and falls. Click or Enter on the way = print at once, Esc = do not print.

import { toast } from "sonner";

const ease = "cubic-bezier(0.25, 0.6, 0.3, 1)";
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
// Phones and tablets print the page around a frame instead of the frame itself: there the paper opens in its own tab, on a tap
const isPhone = () => /iP(hone|ad|od)|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const COLOURS = ["#6366f1", "#f59e0b", "#10b981", "#ec4899", "#38bdf8", "#f43f5e"];
const PARTY = 1200; // ms
let open = false;

/** html: a whole document. prepare: last changes to it before it is shown. party: coloured bits, for money that came in. */
export async function printPaper(html: string, { party = false, prepare }: { party?: boolean; prepare?: (doc: Document) => void } = {}): Promise<void> {
  if (open) return;
  open = true;
  const before = document.activeElement as HTMLElement | null;
  const box = document.createElement("dialog");
  box.className = "pp";
  box.setAttribute("aria-label", "Printing");
  box.innerHTML = `<div class="pp-in"><div class="pp-slot"><i></i></div><div class="pp-clip"><div class="pp-paper"><iframe title="Paper to print" tabindex="-1"></iframe></div></div></div>
    <canvas class="pp-bits"></canvas><button type="button" class="pp-go">Print now</button>`;
  const $ = <T extends HTMLElement>(s: string) => box.querySelector(s) as T;
  const frame = $<HTMLIFrameElement>("iframe"), paper = $(".pp-paper"), clip = $(".pp-clip"), go = $<HTMLButtonElement>(".pp-go");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let stopped = false, hurry = () => {};
  const skip = new Promise<void>((r) => { hurry = r; });
  let printing = false, finish = () => {};
  const done = new Promise<void>((r) => { finish = r; });
  box.addEventListener("keydown", (e) => { if (e.key === "Escape") e.stopPropagation(); }); // or the bill behind it closes too
  box.addEventListener("cancel", (e) => { e.preventDefault(); stopped = true; hurry(); finish(); });
  box.addEventListener("click", () => { if (printing) finish(); else hurry(); });

  const loaded = new Promise((r) => frame.addEventListener("load", r, { once: true }));
  frame.srcdoc = html;
  document.body.append(box);
  box.showModal();
  go.focus();
  const title = document.title;
  try {
    // Pictures (the logo) count as part of loading; a slow one must not hold up the bill
    await Promise.race([loaded, wait(4000)]);
    const win = frame.contentWindow, doc = frame.contentDocument;
    if (!win || !doc?.body) throw new Error("no paper");
    // On the screen only: one white sheet without the grey desk around it. The printed paper does not change.
    doc.head.insertAdjacentHTML("beforeend", "<style>@media screen{html,body{background:#fff!important;overflow:hidden}.page{margin:0!important;box-shadow:none!important}}</style>");
    prepare?.(doc);
    const sheet = doc.querySelector<HTMLElement>(".page"); // sheets of a fixed size: the first one is shown
    const wide = sheet?.offsetWidth || 640;
    frame.style.width = `${wide}px`;
    const long = sheet?.offsetHeight || doc.documentElement.offsetHeight;
    const scale = Math.min(1, clip.clientWidth / wide);
    const tall = Math.min(long * scale, clip.clientHeight - 24); // a longer paper ends at the edge of the screen
    frame.style.height = `${Math.ceil(tall / scale)}px`;
    frame.style.transform = `scale(${scale})`;
    paper.style.cssText = `width:${wide * scale}px;height:${tall}px;visibility:visible`;

    if (!stopped && !calm) {
      const roll = paper.animate([{ transform: "translateY(-102%)" }, { transform: "translateY(0)" }], { duration: 1500, easing: ease, fill: "backwards" });
      await Promise.race([roll.finished, skip]);
      if (roll.playState === "running") roll.finish();
      else { if (party) confetti($<HTMLCanvasElement>(".pp-bits"), $(".pp-slot").getBoundingClientRect()); await Promise.race([wait(party ? PARTY : 300), skip]); }
    }
    if (stopped) return;

    printing = true;
    if (isPhone()) {
      go.textContent = "Print or save as PDF";
      go.addEventListener("click", () => {
        const w = window.open("", "_blank");
        if (!w) { toast.error("Allow pop-ups to print"); return; }
        w.document.write(html.replace("</body>", "<script>window.onload=()=>{window.print()}</script></body>"));
        w.document.close();
        prepare?.(w.document);
      });
    } else {
      go.textContent = "Done"; // for a browser that does not say when its print window closed
      win.addEventListener("afterprint", finish, { once: true });
      document.title = doc.title || title; // the browser offers this as the name of the PDF
      win.focus();
      win.print();
    }
    await done;
    if (!calm && !stopped) {
      await paper.animate([
        { transform: "none", easing: "ease-out" }, { transform: "translateY(10px) rotate(-3deg)", offset: 0.28, easing: "cubic-bezier(0.5, 0, 0.9, 0.5)" },
        { transform: "translateY(110vh) rotate(-14deg)" },
      ], { duration: 620, fill: "forwards" }).finished;
    }
  } finally {
    document.title = title;
    box.remove();
    open = false;
    before?.focus?.();
  }
}

/** One canvas for all bits: 44 moving elements make a slow computer drop frames. Empty when it is over. */
function confetti(canvas: HTMLCanvasElement, slot: DOMRect) {
  const c = canvas.getContext("2d");
  if (!c) return;
  const sharp = Math.min(devicePixelRatio, 2);
  canvas.width = innerWidth * sharp;
  canvas.height = innerHeight * sharp;
  const bits = Array.from({ length: 44 }, (_, i) => {
    const side = Math.random() * 2 - 1;
    return { x: slot.left + slot.width * (0.5 + side * 0.42), vx: side * 190, vy: -230 - Math.random() * 230, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 14, colour: COLOURS[i % COLOURS.length] };
  });
  const from = performance.now();
  const draw = (now: number) => {
    const s = Math.max(0, now - from) / 1000;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (s * 1000 >= PARTY || !canvas.isConnected) return;
    c.globalAlpha = Math.min(1, (PARTY / 1000 - s) / 0.35);
    for (const b of bits) {
      const a = b.turn + b.spin * s, size = sharp * Math.min(1, 0.4 + s * 4);
      c.setTransform(Math.cos(a) * size, Math.sin(a) * size, -Math.sin(a) * size, Math.cos(a) * size, (b.x + b.vx * s) * sharp, (slot.top + 6 + b.vy * s + 520 * s * s) * sharp);
      c.fillStyle = b.colour;
      c.fillRect(-4.5, -3, 9, 6);
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
