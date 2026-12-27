"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon } from "./icons";

/** A panel that slides up over the page. Tap outside, press Escape or use the button to close it. */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="mx-auto mt-auto mb-0 max-h-[90svh] w-full max-w-md translate-y-full overflow-y-auto overscroll-contain rounded-t-[1.75rem] bg-paper text-ink opacity-0 shadow-[0_-18px_50px_-20px_rgb(18_48_31/0.5)] transition-[translate,opacity,display,overlay] transition-discrete duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] backdrop:bg-forest-900/45 backdrop:opacity-0 backdrop:transition-[opacity,display,overlay] backdrop:transition-discrete backdrop:duration-300 open:translate-y-0 open:opacity-100 open:backdrop:opacity-100 starting:open:translate-y-full starting:open:opacity-0 starting:open:backdrop:opacity-0"
    >
      <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 z-10 grid h-11 w-11 place-items-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink">
        <CloseIcon />
      </button>
      {children}
    </dialog>
  );
}
