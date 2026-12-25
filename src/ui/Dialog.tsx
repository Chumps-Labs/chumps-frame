"use client";

import { Close } from "./icons";
import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "./Button";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}

/** The browser's own dialog, so focus stays inside and Esc closes it. */
export function Dialog({ open, onClose, title, children, className = "" }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={`card w-[calc(100vw-32px)] overflow-hidden ${className}`}
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-48px)] flex-col">
          <div className="flex items-center justify-between gap-4 py-2 pr-2 pl-6">
            <h2 className="text-xl tracking-[-0.02em]">{title}</h2>
            <IconButton label="Close" onClick={onClose}>
              <Close className="icon" aria-hidden />
            </IconButton>
          </div>
          <div className="scroll-thin min-h-0 overflow-y-auto">{children}</div>
        </div>
      )}
    </dialog>
  );
}
