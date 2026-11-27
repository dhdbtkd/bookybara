import { Loader2 } from "lucide-react";

export default function Loading() {
  return (
    <div role="status" className="flex min-h-48 items-center justify-center gap-2 text-sm text-stone-600">
      <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" />
      페이지를 불러오는 중…
    </div>
  );
}
