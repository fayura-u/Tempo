"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { createPortal } from "react-dom";
import { RunLoader } from "./run-loader";

function PendingNavigation() {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  // Keep the loader outside transformed links and the mobile navigation bar.
  return createPortal(
    <div className="page-loading pending-navigation">
      <RunLoader label="Loading page" />
    </div>,
    document.body,
  );
}

export function PageLink({ children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <PendingNavigation />
    </Link>
  );
}
