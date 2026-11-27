import { LoadingRegion, Bone } from "@/components/content-skeleton";

export default function Loading() {
  return (
    <LoadingRegion label="홈" className="flex min-h-[calc(100svh-56px)] flex-col items-center justify-center gap-5 py-10 md:min-h-[700px]">
      <Bone className="h-56 w-40 -rotate-6 md:h-72 md:w-52" />
      <Bone className="mt-6 h-7 w-2/3 max-w-80" />
      <Bone className="h-3 w-28" />
      <Bone className="h-12 w-40 rounded-full" />
    </LoadingRegion>
  );
}
