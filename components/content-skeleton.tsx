import type { ReactNode } from "react";

export function LoadingRegion({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label} 불러오는 중</span>
      {children}
    </div>
  );
}

export function Bone({ className }: { className: string }) {
  return <span aria-hidden="true" className={`block rounded-md bg-stone-400/20 motion-safe:animate-pulse ${className}`} />;
}

export function HeadingBones() {
  return (
    <div className="space-y-3 py-3">
      <Bone className="h-3 w-16" />
      <Bone className="h-8 w-2/5 max-w-64" />
      <Bone className="h-3 w-3/5 max-w-80" />
    </div>
  );
}

export function RowBones({ count = 3 }: { count?: number }) {
  return (
    <div className="divide-y divide-stone-400/15">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-2 py-3">
          <Bone className="h-12 w-9 shrink-0" />
          <div className="flex-1 space-y-2">
            <Bone className="h-4 w-3/5 max-w-72" />
            <Bone className="h-3 w-2/5 max-w-48" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChipSkeleton({ label }: { label: string }) {
  return (
    <LoadingRegion label={label} className="flex flex-wrap gap-2">
      {[64, 82, 72].map(width => <span key={width} style={{ width }}><Bone className="h-8 rounded-full" /></span>)}
    </LoadingRegion>
  );
}

export function SearchSkeleton() {
  return <LoadingRegion label="도서 검색 결과" className="rounded-xl bg-white px-2"><RowBones /></LoadingRegion>;
}

export function TextBones() {
  return (
    <div className="space-y-3">
      <Bone className="h-3 w-full" />
      <Bone className="h-3 w-11/12" />
      <Bone className="h-3 w-2/3" />
    </div>
  );
}

export function EditorSkeleton() {
  return <LoadingRegion label="독후감 편집기" className="p-6"><TextBones /></LoadingRegion>;
}

export function BookGridBones({ className = "grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4" }: { className?: string }) {
  return (
    <div className={`grid ${className}`}>
      {[0, 1, 2, 3].map(i => (
        <div key={i} className="space-y-2">
          <Bone className="aspect-[2/3] w-full rounded-xl" />
          <Bone className="h-4 w-3/4" />
          <Bone className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ label }: { label: string }) {
  return <LoadingRegion label={label}><RowBones /></LoadingRegion>;
}
