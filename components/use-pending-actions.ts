"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";

export function usePendingActions() {
  const active = useRef(new Set<string>());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

  async function run(key: string, message: string, action: () => Promise<void>) {
    if (active.current.has(key)) return;
    active.current.add(key);
    setPending(new Set(active.current));
    const id = toast.loading(message);
    try {
      await action();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "요청을 처리하지 못했습니다.");
    } finally {
      toast.dismiss(id);
      active.current.delete(key);
      setPending(new Set(active.current));
    }
  }

  return { pending, run };
}
