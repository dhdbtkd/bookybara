import { LoadingRegion, HeadingBones, RowBones } from "@/components/content-skeleton";

export default function Loading() {
  return (
    <LoadingRegion label="토론 질문" className="space-y-6">
      <HeadingBones />
      <RowBones />
    </LoadingRegion>
  );
}
