import { LoadingRegion, Bone, TextBones, HeadingBones } from "@/components/content-skeleton";

export default function Loading() {
  return (
    <LoadingRegion label="모임 일정" className="space-y-8 pt-6">
      <HeadingBones />
      <div className="grid gap-8 md:grid-cols-[1fr_260px]">
        <div className="space-y-4">
          <Bone className="h-8 w-32" />
          <div aria-hidden="true" className="grid grid-cols-7 gap-px overflow-hidden rounded-xl">
            {Array.from({ length: 35 }, (_, i) => <Bone key={i} className="h-[76px] rounded-none" />)}
          </div>
        </div>
        <div className="space-y-4">
          <Bone className="h-56 w-full rounded-xl" />
          <TextBones />
        </div>
      </div>
    </LoadingRegion>
  );
}
