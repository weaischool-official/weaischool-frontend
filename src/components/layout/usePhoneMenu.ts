import { useEffect, useState } from "react";

/** Phone menu state of both panels: Esc closes it, focus goes back to the menu button, and it closes when the screen
 *  gets wide (the page behind is `inert` while it is open). */
export function usePhoneMenu() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const wide = window.matchMedia("(min-width: 1024px)");
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", close);
    return () => {
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", close);
      document.querySelector<HTMLElement>('[aria-label="Open menu"]')?.focus();
    };
  }, [open]);
  return [open, setOpen] as const;
}
