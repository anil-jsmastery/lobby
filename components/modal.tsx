"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** A native <dialog> opened as a modal while `open` is true. Focuses `[data-autofocus]` on open. */
export function Modal({ open, onClose, children, ...aria }: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  "aria-labelledby"?: string;
  "aria-label"?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="dlg" onClose={onClose} {...aria}>
      {open && children}
    </dialog>
  );
}
