"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { btn } from "@/components/admin-ui";
import type { PdfMeeting, PdfReview, PdfQuestion } from "./review-pdf-document";

interface Props {
  meetingId: string;
  selectedMembers: string[];
  includeQuestions: boolean;
  randomize?: boolean;
  disabled?: boolean;
}

export default function PdfDownloadButton({ meetingId, selectedMembers, includeQuestions, randomize, disabled }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleGenerate() {
    if (disabled || loading) return;
    setLoading(true);
    setError("");
    try {
      // 데이터 fetch
      const [meetingRes, questionsRes] = await Promise.all([
        fetch(`/api/meetings/${meetingId}`),
        fetch(`/api/discussion?meetingId=${meetingId}`),
      ]);

      const { meeting: rawMeeting, reviews: allReviews } = await meetingRes.json();
      const questionsRaw = questionsRes.ok ? await questionsRes.json() : [];

      const meeting: PdfMeeting = rawMeeting;

      // selectedMembers 순서대로 정렬 (랜덤이면 Fisher-Yates 셔플)
      let orderedMembers = [...selectedMembers];
      if (randomize) {
        for (let i = orderedMembers.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [orderedMembers[i], orderedMembers[j]] = [orderedMembers[j], orderedMembers[i]];
        }
      }

      const reviews: PdfReview[] = orderedMembers
        .map((name) => (allReviews ?? []).find((r: PdfReview) => r.author_name === name))
        .filter(Boolean) as PdfReview[];
      const questions: PdfQuestion[] = Array.isArray(questionsRaw)
        ? questionsRaw.filter((q: any) => q.is_public !== false)
        : [];

      // react-pdf는 SSR 비호환 → 런타임에 import
      const [{ pdf }, { default: ReviewPdfDocument }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./review-pdf-document"),
      ]);

      const blob = await pdf(
        <ReviewPdfDocument
          meeting={meeting}
          reviews={reviews}
          questions={questions}
          selectedMembers={orderedMembers}
          includeQuestions={includeQuestions}
        />
      ).toBlob();

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${meeting.title.replace(/\s+/g, "_")}_책피바라.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      setError("PDF 생성 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        onClick={handleGenerate}
        disabled={disabled || loading}
        className={btn("primary", "lg", "w-full")}
      >
        {loading ? (
          <><Loader2 className="w-5 h-5 animate-spin" /> PDF 만드는 중</>
        ) : (
          <><Download className="w-5 h-5" /> PDF 내려받기</>
        )}
      </button>
      {error && <p className="text-[13px] text-brick text-center">{error}</p>}
    </div>
  );
}
