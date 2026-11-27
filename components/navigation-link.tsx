"use client";

import Link, { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";
import type { ComponentProps } from "react";

export function NavigationStatus() {
  return createPortal(
    <span role="status" className="pointer-events-none fixed left-1/2 top-4 z-[100] -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-white shadow-md">
      페이지를 여는 중…
    </span>,
    document.body
  );
}

function LinkStatus() {
  const { pending } = useLinkStatus();
  return pending ? <NavigationStatus /> : null;
}

export default function NavigationLink({ children, ...props }: ComponentProps<typeof Link>) {
  return <Link {...props}>{children}<LinkStatus /></Link>;
}
