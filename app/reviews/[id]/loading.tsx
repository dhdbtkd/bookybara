import { LoadingRegion, Bone, TextBones, HeadingBones } from "@/components/content-skeleton";

export default function Loading() {
  return (
    <LoadingRegion label="독후감" className="mx-auto w-full max-w-2xl space-y-8">
      <Bone className="h-4 w-24" />
      <Bone className="h-6 w-40 rounded-full" />
      <div className="flex items-center gap-4">
        <Bone className="size-12 rounded-full" />
        <div className="flex-1"><HeadingBones /></div>
        <Bone className="h-20 w-14" />
      </div>
      <TextBones />
    </LoadingRegion>
  );
}
