import { LoadingRegion, TextBones, HeadingBones } from "@/components/content-skeleton";

export default function Loading() {
  return (
    <LoadingRegion label="인쇄용 문서" className="mx-auto min-h-[80vh] w-full max-w-[210mm] space-y-12 bg-white p-10 print:hidden">
      <HeadingBones />
      <TextBones />
      <TextBones />
    </LoadingRegion>
  );
}
