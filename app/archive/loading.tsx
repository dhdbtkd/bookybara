import { LoadingRegion, HeadingBones, RowBones } from "@/components/content-skeleton";

export default function Loading() {
  return (
    <LoadingRegion label="책 아카이브" className="space-y-6">
      <HeadingBones />
      <RowBones />
    </LoadingRegion>
  );
}
