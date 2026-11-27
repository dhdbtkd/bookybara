import { LoadingRegion, Bone, TextBones, HeadingBones } from "@/components/content-skeleton";

export default function Loading() {
  return (
    <LoadingRegion label="관리자 화면" className="mx-auto w-full max-w-3xl space-y-6 py-6">
      <HeadingBones />
      <div className="space-y-3 rounded-3xl bg-white p-6"><TextBones /><Bone className="h-11 w-full" /></div>
    </LoadingRegion>
  );
}
