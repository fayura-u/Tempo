import { X } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { showSheet } from "./tempo-motion";

export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    const revert = showSheet(dialog);
    return () => {
      revert();
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-heading"
      onCancel={(e) => {
        e.preventDefault();
        close?.();
      }}
    >
      <div className="sheet">
        <div className="dialog-title">
          <h2 id="dialog-heading">{title}</h2>
          {close && (
            <button
              type="button"
              className="icon"
              aria-label="Close"
              onClick={close}
            >
              <X size={21} />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
