import { LoadingRegion, Bone, TextBones, HeadingBones, RowBones } from "@/components/content-skeleton";

export default function Loading() {
  return (
    <LoadingRegion label="모임 상세" className="space-y-10">
      <Bone className="h-4 w-20" />
      <div className="grid items-center gap-8 md:grid-cols-[1fr_210px]">
        <div className="space-y-7"><HeadingBones /><TextBones /><Bone className="h-12 w-44" /></div>
        <Bone className="mx-auto h-[270px] w-[180px] rounded-xl" />
      </div>
      <RowBones />
    </LoadingRegion>
  );
}
