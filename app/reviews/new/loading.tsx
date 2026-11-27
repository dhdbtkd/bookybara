import { LoadingRegion, Bone, TextBones } from "@/components/content-skeleton";

export default function Loading() {
  return (
    <LoadingRegion label="독후감 작성 화면" className="space-y-5">
      <Bone className="h-4 w-24" />
      <Bone className="h-24 w-full rounded-2xl" />
      <Bone className="h-8 w-48" />
      <div className="min-h-[50dvh] rounded-xl bg-white p-6"><TextBones /></div>
    </LoadingRegion>
  );
}
