import { useEffect, useRef, useState } from "react";

const FIELDS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/** Keyboard for our popups: focus goes in, Tab stays in, Esc closes, focus returns. Put the ref on the outer div. */
export function useModal(onClose: () => void, open = true) {
  const box = useRef<HTMLDivElement>(null);
  const [opener] = useState(() => (typeof document === "undefined" ? null : document.activeElement as HTMLElement | null));
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const el = box.current;
    const now = document.activeElement as HTMLElement | null;
    const before = el?.contains(now) ? opener : now;
    if (el && before === now) { // a field with autoFocus keeps it
      el.tabIndex = -1;
      el.style.outline = "none";
      el.focus({ preventScroll: true });
    }
    const onKey = (e: KeyboardEvent) => {
      if (!el || document.querySelector("dialog[open]")) return; // approval code or print window on top
      if (e.key === "Escape" && !e.defaultPrevented) return close.current();
      if (e.key !== "Tab") return;
      const all = [...el.querySelectorAll<HTMLElement>(FIELDS)].filter((x) => x.offsetParent);
      const at = document.activeElement, first = all[0], last = all[all.length - 1];
      const to = !el.contains(at) ? first : e.shiftKey ? (at === first || at === el) && last : at === last && first;
      if (to) { e.preventDefault(); to.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [open, opener]);
  return box;
}
