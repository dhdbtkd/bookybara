import { LoadingRegion, Bone, BookGridBones, HeadingBones } from "@/components/content-skeleton";

export default function Loading() {
  return (
    <LoadingRegion label="도서 목록" className="space-y-6 pt-6">
      <HeadingBones />
      <Bone className="h-9 w-48" />
      <BookGridBones />
    </LoadingRegion>
  );
}
