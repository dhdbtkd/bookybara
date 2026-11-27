import { LoadingRegion, Bone, HeadingBones, RowBones } from "@/components/content-skeleton";

export default function Loading() {
  return (
    <LoadingRegion label="독후감 목록" className="flex flex-col gap-6 md:flex-row md:gap-10">
      <div className="space-y-4 md:w-44"><HeadingBones /><Bone className="h-9 w-full" /></div>
      <div className="flex-1 space-y-5"><HeadingBones /><RowBones /></div>
    </LoadingRegion>
  );
}
