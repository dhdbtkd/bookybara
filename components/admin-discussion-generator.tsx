"use client";

import { ChipSkeleton, ListSkeleton } from "@/components/content-skeleton";
import { useState, useEffect, useMemo, useCallback } from "react";
import { Sparkles, Eye, EyeOff, ChevronRight, Search, BookOpen, Pencil, Trash2, Check, RefreshCw, ShieldCheck, Loader2 } from "lucide-react";
import { Icon } from "@iconify/react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, EmptyState, Segmented, Badge, btn, iconBtn, SHEET } from "@/components/admin-ui";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePendingActions } from "@/components/use-pending-actions";
import { fetchChecked } from "@/lib/fetch-checked";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import ConfirmModal from "@/components/confirm-modal";
import { format } from "date-fns";
import { ko } from "date-fns/locale";

// ── 타입 ──
type Book = { id: number; title: string; author: string; cover_url?: string | null; cover_url_hires?: string | null };
type Meeting = { id: number; title: string; date: string; books: Book[] };
type Review = { id: number; author_name: string; content: string; book_id: number | null };
type Discussion = {
  id: number; questions: string; is_public: boolean;
  meeting_id: number | null;
  meetings: { title: string } | null;
};

// ── 모델 목록 (input 가격 기준: $/MTok) ──
type ModelInfo = {
  value: string;
  label: string;
  badge?: string;
  inputPrice: number;
  outputPrice: number;
  /** provider 전환 시 고를 모델. 목록 순서가 바뀌어도 안 깨지도록 위치 대신 플래그로 지정한다. */
  default?: boolean;
  /** 자체 서버 목록에서만 채운다. 제공자별 소제목을 붙이기 위한 값. */
  group?: string;
  /** 실호출 확인 결과. 확인 전이면 undefined. */
  available?: boolean | null;
  reason?: string;
};

/** /api/discussion/models 응답 한 건. */
type OracleModel = {
  id: string;
  label: string;
  ownedBy: string;
  group: string;
  available: boolean | null;
  reason?: string;
};

type Provider = "claude" | "claude-oracle" | "openai";

// metered=false 는 토큰당 과금이 아니라 구독으로 나가는 경로다.
const PROVIDERS: Record<Provider, { label: string; icon: string; env: string; metered: boolean }> = {
  claude:          { label: "Anthropic", icon: "simple-icons:anthropic", env: "ANTHROPIC_API_KEY",                   metered: true  },
  "claude-oracle": { label: "Oracle",    icon: "simple-icons:oracle",    env: "CLIPROXY_BASE_URL / CLIPROXY_API_KEY", metered: false },
  openai:          { label: "OpenAI",    icon: "simple-icons:openai",    env: "OPENAI_API_KEY",                      metered: true  },
};

/** 자체 서버 목록을 못 받았을 때, 그리고 목록에 있으면 기본으로 고를 모델. */
const ORACLE_DEFAULT_MODEL = "claude-opus-5";

const MODELS: Record<Provider, ModelInfo[]> = {
  claude: [
    { value: "claude-opus-5",     label: "Claude Opus 5",     badge: "권장",     inputPrice: 5,  outputPrice: 25, default: true },
    { value: "claude-fable-5",    label: "Claude Fable 5",    badge: "최고성능", inputPrice: 10, outputPrice: 50 },
    { value: "claude-sonnet-5",   label: "Claude Sonnet 5",   inputPrice: 2,  outputPrice: 10 },
    { value: "claude-sonnet-4-6", label: "Claude Sonnet 4.6", inputPrice: 3,  outputPrice: 15 },
    { value: "claude-haiku-4-5",  label: "Claude Haiku 4.5",  badge: "빠름",     inputPrice: 1,  outputPrice: 5  },
  ],
  // 자체 서버는 목록을 /api/discussion/models 에서 받아온다(ORACLE_DEFAULT_MODEL 참고).
  // 서버가 내려갔을 때만 이 폴백을 쓴다. 구독으로 나가므로 토큰 단가는 0 이다.
  "claude-oracle": [
    { value: ORACLE_DEFAULT_MODEL, label: "Claude Opus 5", badge: "권장", inputPrice: 0, outputPrice: 0, default: true },
  ],
  openai: [
    { value: "gpt-5.4",      label: "GPT-5.4",       inputPrice: 2.50,  outputPrice: 15.00 },
    { value: "gpt-5.4-mini", label: "GPT-5.4 mini",  badge: "권장",     inputPrice: 0.75,  outputPrice: 4.50, default: true },
    { value: "gpt-5.4-nano", label: "GPT-5.4 nano",  badge: "빠름",     inputPrice: 0.20,  outputPrice: 1.25  },
    { value: "gpt-4o",       label: "GPT-4o",         inputPrice: 5.00,  outputPrice: 22.50 },
    { value: "gpt-4o-mini",  label: "GPT-4o mini",   inputPrice: 0.075, outputPrice: 0.30  },
  ],
};

function estimateCost(text: string, modelInfo: ModelInfo): number {
  return (text.length * 1.5 / 1_000_000) * modelInfo.inputPrice;
}

function buildPromptPreview(
  meeting: Meeting | null,
  selectedBook: Book | null,
  reviews: Review[],
  selectedIds: Set<number>
): string {
  if (!meeting) return "";
  const selected = reviews.filter((r) => selectedIds.has(r.id));
  const bookInfo = selectedBook
    ? `"${selectedBook.title}" (저자: ${selectedBook.author})`
    : `"${meeting.title}"`;
  const reviewsText =
    selected.length > 0
      ? selected.map((r) => `[${r.author_name}]\n${r.content}`).join("\n\n---\n\n")
      : "아직 독후감이 없습니다.";
  return `독서모임에서 ${bookInfo}를 읽었습니다.

제출된 독후감 (${selected.length}편):
${reviewsText}

위 독후감들을 바탕으로 독서모임 토론에 활용할 수 있는 질문 5개를 생성해주세요.
질문은 다양한 관점(주제, 인물, 사회적 맥락, 개인적 경험 연결 등)을 다루어야 합니다.

반드시 JSON 배열 형식으로만 답변해주세요:
["질문1", "질문2", "질문3", "질문4", "질문5"]`;
}

// ── 질문 카드 (수정/삭제 포함) ──────────────────────────────
function DiscussionCard({
  d,
  onTogglePublic,
  onSaveQuestions,
  onDelete,
}: {
  d: Discussion;
  onTogglePublic: (id: number, current: boolean) => Promise<void>;
  onSaveQuestions: (id: number, questions: string[]) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const qs: string[] = JSON.parse(d.questions);
  const { pending, run } = usePendingActions();
  const busy = pending.has("card");
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  // 네이티브 confirm 은 스타일을 못 입히고 브라우저마다 다르게 뜬다.
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  function startEdit(i: number) {
    setEditingIdx(i);
    setEditText(qs[i]);
  }

  function cancelEdit() {
    setEditingIdx(null);
    setEditText("");
  }

  async function saveEdit(i: number) {
    if (!editText.trim()) return;
    const next = qs.map((q, idx) => idx === i ? editText.trim() : q);
    await onSaveQuestions(d.id, next);
    setEditingIdx(null);
  }

  async function deleteQuestion(i: number) {
    const next = qs.filter((_, idx) => idx !== i);
    await onSaveQuestions(d.id, next);
    toast.success("질문이 삭제되었습니다.");
  }

  return (
    <Card
      title={d.meetings?.title ?? "—"}
      action={<Badge tone={d.is_public ? "pine" : "gray"}>{d.is_public ? "공개" : "비공개"}</Badge>}
    >
      <fieldset disabled={busy}>
        <ol className="space-y-1 -mx-2 md:-mx-3">
          {qs.map((q, i) => (
            <li key={i} className="group flex gap-3 px-2 md:px-3 py-2.5 rounded-2xl hover:bg-parchment/60">
              <span className="w-7 h-7 rounded-full bg-brick/10 text-brick text-[13px] font-bold flex items-center justify-center flex-shrink-0 tabular-nums">{i + 1}</span>
              {editingIdx === i ? (
                <div className="flex-1 space-y-2">
                  <Textarea
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    rows={3}
                    autoFocus
                    className="resize-none"
                    aria-label={`${i + 1}번 질문`}
                  />
                  <div className="flex gap-2 justify-end">
                    <button onClick={cancelEdit} className={btn("gray", "sm")}>취소</button>
                    <button onClick={() => run("card", "질문 저장 중", () => saveEdit(i))} className={btn("primary", "sm")}>저장</button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-start justify-between gap-2 min-w-0">
                  <span className="text-[15px] leading-relaxed text-ink pt-0.5">{q}</span>
                  <div className="flex flex-shrink-0 -my-1.5 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity">
                    <button onClick={() => startEdit(i)} className={iconBtn("default", "w-9 h-9")} aria-label={`${i + 1}번 질문 수정`}>
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => run("card", "질문 삭제 중", () => deleteQuestion(i))} className={iconBtn("danger", "w-9 h-9")} aria-label={`${i + 1}번 질문 삭제`}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
        {qs.length === 0 && <EmptyState text="질문을 모두 지웠어요." />}

        <div className="grid grid-cols-2 gap-2 mt-5">
          <button onClick={() => run("card", "공개 상태 변경 중", () => onTogglePublic(d.id, d.is_public))} className={btn("gray", "md")}>
            {d.is_public ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            {d.is_public ? "비공개로 돌리기" : "공개하기"}
          </button>
          <button onClick={() => setConfirmingDelete(true)} className={btn("danger", "md")}>
            <Trash2 className="w-4 h-4" /> 전부 삭제
          </button>
        </div>
      </fieldset>

      <ConfirmModal
        open={confirmingDelete}
        title="토론 질문을 삭제할까요?"
        description={`${d.meetings?.title ?? "이 모임"}의 질문 ${qs.length}개가 모두 사라져요. 되돌릴 수 없어요.`}
        confirmLabel="삭제"
        destructive
        onConfirm={async () => { await onDelete(d.id); setConfirmingDelete(false); }}
        onCancel={() => setConfirmingDelete(false)}
      />
    </Card>
  );
}

export default function AdminDiscussionGenerator({
  meetings,
  discussions: initialDiscussions,
}: {
  meetings: Meeting[];
  discussions: Discussion[];
}) {
  const [tab, setTab] = useState<"generate" | "list">("generate");
  const [discussions, setDiscussions] = useState<Discussion[]>(initialDiscussions);
  useEffect(() => { setDiscussions(initialDiscussions); }, [initialDiscussions]);

  // ── 선택 상태 ──
  const [meetingId, setMeetingId] = useState("");
  const [selectedBookId, setSelectedBookId] = useState<number | null>(null);

  // ── 독후감 (meeting 전체) ──
  const [allReviews, setAllReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  // ── AI 설정 ──
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [provider, setProvider] = useState<Provider>("claude");
  const [model, setModel] = useState("claude-opus-5");
  const [generating, setGenerating] = useState(false);

  // ── 자체 서버 모델 목록 ──
  // 서버에 로그인된 계정이 바뀌면 쓸 수 있는 모델도 바뀐다. 코드에 박지 않고 받아온다.
  const [oracleModels, setOracleModels] = useState<OracleModel[] | null>(null);
  const [oracleError, setOracleError] = useState<string | null>(null);
  const [loadingOracle, setLoadingOracle] = useState(false);
  const [probing, setProbing] = useState(false);
  const [mode, setMode] = useState<"append" | "replace">("append");

  // ── 모달 ──
  const [meetingPickerOpen, setMeetingPickerOpen] = useState(false);
  const [meetingSearch, setMeetingSearch] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  // ── 환율 ──
  const [currencyKRW, setCurrencyKRW] = useState(false);
  const [usdToKrw, setUsdToKrw] = useState<number | null>(null);
  useEffect(() => {
    if (!currencyKRW || usdToKrw !== null) return;
    fetch("https://open.er-api.com/v6/latest/USD")
      .then((r) => r.json())
      .then((data) => setUsdToKrw(data?.rates?.KRW ?? null))
      .catch(() => setUsdToKrw(null));
  }, [currencyKRW, usdToKrw]);

  function formatCost(usd: number) {
    if (!currencyKRW || usdToKrw === null) return usd < 0.001 ? "<$0.001" : `$${usd.toFixed(4)}`;
    const krw = usd * usdToKrw;
    return krw < 1 ? "<₩1" : `₩${Math.round(krw).toLocaleString()}`;
  }
  function formatInputPrice(usdPerMTok: number) {
    if (!currencyKRW || usdToKrw === null) return `$${usdPerMTok}/MTok`;
    return `₩${Math.round(usdPerMTok * usdToKrw).toLocaleString()}/MTok`;
  }

  const selectedMeeting = meetings.find((m) => String(m.id) === meetingId) ?? null;
  // 한 모임 = 한 행이므로 첫 매치가 그 모임의 질문 카드다.
  const existingDiscussion = meetingId
    ? discussions.find((d) => d.meeting_id === Number(meetingId)) ?? null
    : null;
  const existingCount = existingDiscussion ? (JSON.parse(existingDiscussion.questions) as string[]).length : 0;
  const selectedBook = selectedMeeting?.books.find((b) => b.id === selectedBookId) ?? null;

  // 모임 변경 → 독후감 로드, 책 초기화
  useEffect(() => {
    if (!meetingId) { setLoadingReviews(false); setAllReviews([]); setSelectedIds(new Set()); setSelectedBookId(null); return; }
    setLoadingReviews(true);
    setSelectedBookId(null);
    const controller = new AbortController();
    fetchChecked(`/api/meetings/${meetingId}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        if (controller.signal.aborted) return;
        const rv: Review[] = data.reviews ?? [];
        setAllReviews(rv);
        setSelectedIds(new Set(rv.map((r: Review) => r.id)));
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setAllReviews([]); setSelectedIds(new Set());
        toast.error("모임 자료를 불러오지 못했습니다.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoadingReviews(false); });
    return () => controller.abort();
  }, [meetingId]);

  // 책 선택 변경 → 해당 책의 독후감만 선택
  useEffect(() => {
    if (selectedBookId === null) {
      setSelectedIds(new Set(allReviews.map((r) => r.id)));
    } else {
      const bookReviews = allReviews.filter((r) => r.book_id === selectedBookId);
      setSelectedIds(new Set(bookReviews.map((r) => r.id)));
    }
  }, [selectedBookId, allReviews]);

  // 자체 서버 목록 조회. probe=1 이면 각 모델에 실제로 찔러보고 사용 가능 여부까지 채운다.
  const loadOracleModels = useCallback(async (probe: boolean) => {
    const setBusy = probe ? setProbing : setLoadingOracle;
    setBusy(true);
    try {
      const res = await fetch(`/api/discussion/models${probe ? "?probe=1" : ""}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
      setOracleModels(body.models as OracleModel[]);
      setOracleError(null);
      return body.models as OracleModel[];
    } catch (e) {
      // 목록을 못 받아도 폴백 모델로 생성은 되어야 한다. 막지 않고 알리기만 한다.
      setOracleError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  // 자체 서버를 처음 고르는 순간 한 번만 받아온다.
  useEffect(() => {
    if (provider !== "claude-oracle" || oracleModels || oracleError || loadingOracle) return;
    loadOracleModels(false);
  }, [provider, oracleModels, oracleError, loadingOracle, loadOracleModels]);

  // 현재 provider 에서 고를 수 있는 모델. 자체 서버는 받아온 목록이 있으면 그걸 쓴다.
  const modelOptions: ModelInfo[] = useMemo(() => {
    if (provider !== "claude-oracle" || !oracleModels) return MODELS[provider];
    if (oracleModels.length === 0) return MODELS[provider];
    return oracleModels.map((m) => ({
      value: m.id,
      label: m.label,
      badge: m.id === ORACLE_DEFAULT_MODEL ? "권장" : undefined,
      inputPrice: 0,
      outputPrice: 0,
      default: m.id === ORACLE_DEFAULT_MODEL,
      group: m.group,
      available: m.available,
      reason: m.reason,
    }));
  }, [provider, oracleModels]);

  // 고를 수 있는 목록이 바뀌면(provider 전환, 자체 서버 목록 도착) 기본 모델로 맞춘다.
  // 이미 고른 모델이 새 목록에도 있으면 그대로 둔다.
  useEffect(() => {
    setModel((current) => {
      if (modelOptions.some((m) => m.value === current && m.available !== false)) return current;
      return (modelOptions.find((m) => m.default && m.available !== false) ?? modelOptions.find((m) => m.available !== false))?.value ?? "";
    });
  }, [modelOptions]);

  // 현재 표시할 독후감 (책 선택 시 필터)
  const visibleReviews = selectedBookId !== null
    ? allReviews.filter((r) => r.book_id === selectedBookId)
    : allReviews;

  const filteredMeetings = useMemo(() => {
    const q = meetingSearch.trim().toLowerCase();
    const filtered = q
      ? meetings.filter((m) =>
          m.title.toLowerCase().includes(q) ||
          m.books.some((b) => b.title.toLowerCase().includes(q)) ||
          format(new Date(m.date), "yyyy.M.d").includes(q)
        )
      : [...meetings];
    return filtered.sort((a, b) => b.date.localeCompare(a.date));
  }, [meetings, meetingSearch]);

  function toggleReview(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selectedIds.size === visibleReviews.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(visibleReviews.map((r) => r.id)));
  }

  async function generate() {
    if (!meetingId) { toast.error("모임을 선택해주세요."); return; }
    setGenerating(true);
    toast.info("AI가 토론 질문을 생성 중입니다...");
    try {
      const res = await fetch("/api/discussion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meeting_id: Number(meetingId),
          book_id: selectedBookId ?? undefined,
          review_ids: selectedIds.size > 0 ? [...selectedIds] : undefined,
          provider,
          model,
          mode,
        }),
      });
      if (!res.ok) {
        const text = await res.text();
        let message = "질문을 생성하지 못했습니다. 다시 시도해주세요.";
        try { message = JSON.parse(text)?.error ?? message; } catch {}
        throw new Error(message);
      }
      const saved = await res.json();
      const card = { ...saved, meetings: selectedMeeting ? { title: selectedMeeting.title } : null };
      // 한 모임은 한 행이다. 이미 있으면 새로 쌓지 않고 그 자리에서 갱신한다.
      setDiscussions((prev) =>
        prev.some((d) => d.id === card.id) ? prev.map((d) => (d.id === card.id ? card : d)) : [card, ...prev]
      );
      toast.success(existingDiscussion ? "토론 질문이 갱신되었습니다." : "토론 질문을 생성했습니다.");
      setTab("list");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "질문을 생성하지 못했습니다. 다시 시도해주세요.");
    } finally {
      setGenerating(false);
    }
  }

  async function saveQuestions(id: number, newQuestions: string[]) {
    await fetchChecked("/api/discussion", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, questions: newQuestions }),
    });
    // 질문을 전부 지우면 서버가 행째로 지운다. 목록에서도 카드를 뺀다.
    if (newQuestions.length === 0) setDiscussions((prev) => prev.filter((d) => d.id !== id));
    else setDiscussions((prev) =>
      prev.map((d) => d.id === id ? { ...d, questions: JSON.stringify(newQuestions) } : d)
    );
  }

  async function deleteDiscussion(id: number) {
    await fetchChecked(`/api/discussion?id=${id}`, { method: "DELETE" });
    setDiscussions((prev) => prev.filter((d) => d.id !== id));
    toast.success("삭제되었습니다.");
  }

  async function togglePublic(id: number, current: boolean) {
    await fetchChecked("/api/discussion", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, is_public: !current }),
    });
    setDiscussions((prev) => prev.map((d) => d.id === id ? { ...d, is_public: !current } : d));
    toast.success(current ? "비공개로 변경" : "공개로 변경");
  }

  const promptPreview = buildPromptPreview(selectedMeeting, selectedBook, visibleReviews, selectedIds);

  const canGenerate =
    !!meetingId &&
    !loadingReviews &&
    (visibleReviews.length === 0 || selectedIds.size > 0) &&
    modelOptions.some((m) => m.value === model && m.available !== false);

  return (
    <div className="space-y-4">
      <Segmented
        layoutId="admin-discussion-tab"
        value={tab}
        onChange={setTab}
        className="bg-white"
        options={[
          { value: "generate", label: "질문 만들기" },
          { value: "list", label: `만든 질문${discussions.length > 0 ? ` ${discussions.length}` : ""}` },
        ]}
      />

      {/* ── 만들기 ── */}
      {tab === "generate" && (
        <>
          <Card title="어떤 모임인가요?">
            <button
              type="button"
              onClick={() => { setMeetingSearch(""); setMeetingPickerOpen(true); }}
              className="toss-field w-full flex items-center justify-between text-left cursor-pointer tap"
            >
              {selectedMeeting ? (
                <span className="text-ink font-semibold truncate">
                  {selectedMeeting.title}
                  <span className="font-normal text-stone-500 ml-2">{format(new Date(selectedMeeting.date), "M월 d일", { locale: ko })}</span>
                </span>
              ) : (
                <span className="text-stone-500">모임을 골라주세요</span>
              )}
              <ChevronRight className="w-5 h-5 text-stone-400 flex-shrink-0 ml-2" />
            </button>
          </Card>

          {/* 책이 두 권 이상일 때만 */}
          {selectedMeeting && selectedMeeting.books.length >= 2 && (
            <Card title="어떤 책으로 만들까요?">
              <div className="flex flex-wrap gap-2">
                {[{ id: null as number | null, title: "전체", cover: null as string | null }, ...selectedMeeting.books.map((b) => ({ id: b.id as number | null, title: b.title, cover: b.cover_url_hires ?? b.cover_url ?? null }))].map((b) => {
                  const on = selectedBookId === b.id;
                  return (
                    <button
                      key={b.id ?? "all"}
                      type="button"
                      onClick={() => setSelectedBookId(b.id)}
                      aria-pressed={on}
                      className={cn(
                        "inline-flex items-center gap-2 h-11 rounded-full text-[14px] font-semibold tap cursor-pointer",
                        b.cover ? "pl-1.5 pr-4" : "px-4",
                        on ? "bg-brick/10 text-brick ring-1 ring-inset ring-brick/40" : "bg-parchment text-stone-700 hover:bg-sand/60"
                      )}
                    >
                      {b.cover && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={b.cover} alt="" className="w-6 h-8 object-cover rounded-[4px]" />
                      )}
                      <span className="truncate max-w-[180px]">{b.title}</span>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}

          <Card
            title="어떤 독후감을 참고할까요?"
            description={meetingId && !loadingReviews && visibleReviews.length > 0 ? `${selectedIds.size}/${visibleReviews.length}편 골랐어요` : undefined}
            action={visibleReviews.length > 0 && (
              <button type="button" onClick={toggleAll} className={btn("gray", "sm")}>
                {selectedIds.size === visibleReviews.length ? "전체 해제" : "전체 선택"}
              </button>
            )}
          >
            {!meetingId ? (
              <p className="text-[14px] text-stone-500">모임을 먼저 골라주세요.</p>
            ) : loadingReviews ? (
              <ChipSkeleton label="참고할 독후감" />
            ) : visibleReviews.length === 0 ? (
              <p className="text-[14px] text-stone-500">
                {selectedBookId !== null ? "이 책에 쓴 독후감이 없어요." : "이 모임에 독후감이 없어요."} 독후감 없이 만들게요.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {visibleReviews.map((r) => {
                  const on = selectedIds.has(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => toggleReview(r.id)}
                      aria-pressed={on}
                      className={cn(
                        "inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[14px] font-semibold tap cursor-pointer",
                        on ? "bg-brick/10 text-brick ring-1 ring-inset ring-brick/40" : "bg-parchment text-stone-500 hover:bg-sand/60"
                      )}
                    >
                      {on && <Check className="w-4 h-4" />}
                      {r.author_name}
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <Card
            title="어떤 AI로 만들까요?"
            action={
              <button type="button" onClick={() => setCurrencyKRW((v) => !v)} className={btn("gray", "sm")}>
                {currencyKRW ? "원화" : "달러"}
                {currencyKRW && usdToKrw !== null && <span className="font-normal text-stone-500">≈{Math.round(usdToKrw).toLocaleString()}원</span>}
                {currencyKRW && usdToKrw === null && <Loader2 className="w-3 h-3 animate-spin" />}
              </button>
            }
          >
            <div className="space-y-4">
              <Segmented
                layoutId="admin-discussion-provider"
                value={provider}
                onChange={setProvider}
                options={(Object.keys(PROVIDERS) as Provider[]).map((p) => ({
                  value: p,
                  label: (
                    <>
                      <Icon icon={PROVIDERS[p].icon} className="w-3.5 h-3.5" />
                      {PROVIDERS[p].label}
                      {!PROVIDERS[p].metered && <span className="text-[11px] font-bold text-brick">구독</span>}
                    </>
                  ),
                }))}
              />

              {provider === "claude-oracle" && (
                <div className="flex items-center gap-2 flex-wrap">
                  <button type="button" onClick={() => loadOracleModels(false)} disabled={loadingOracle || probing} className={btn("gray", "sm")}>
                    <RefreshCw className={cn("w-3.5 h-3.5", loadingOracle && "animate-spin")} />
                    목록 새로고침
                  </button>
                  <button type="button" onClick={() => loadOracleModels(true)} disabled={loadingOracle || probing} className={btn("gray", "sm")}>
                    <ShieldCheck className={cn("w-3.5 h-3.5", probing && "animate-pulse")} />
                    {probing ? "확인 중" : "쓸 수 있는지 확인"}
                  </button>
                  <span className="text-[13px] text-stone-500">
                    {oracleModels
                      ? `서버 모델 ${oracleModels.length}개`
                      : loadingOracle
                        ? "목록 불러오는 중"
                        : "목록 미조회"}
                  </span>
                </div>
              )}

              {oracleError && provider === "claude-oracle" && (
                <p className="text-[13px] text-brick bg-brick/8 rounded-xl px-4 py-3">
                  {oracleError} · 아래 기본 목록으로 계속 만들 수 있어요.
                </p>
              )}

              {provider === "claude-oracle" && loadingOracle && !oracleModels ? (
                <ListSkeleton label="모델 목록" />
              ) : (
                <div className="space-y-2" role="radiogroup" aria-label="모델">
                  {modelOptions.map((m, i) => {
                    const reviewsText = visibleReviews.filter((r) => selectedIds.has(r.id)).map((r) => r.content).join(" ");
                    const cost = estimateCost(reviewsText, m);
                    const isSelected = model === m.value;
                    // 확인 결과 거절된 모델은 고르지 못하게 막는다. 고르면 생성이 실패한다.
                    const blocked = m.available === false;
                    // 제공자가 바뀌는 지점에만 소제목을 넣는다.
                    const heading = m.group && m.group !== modelOptions[i - 1]?.group ? m.group : null;
                    return (
                      <div key={m.value}>
                        {heading && <p className="text-[13px] font-semibold text-stone-500 mt-4 mb-2 first:mt-0">{heading}</p>}
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => setModel(m.value)}
                          disabled={blocked}
                          title={blocked ? m.reason : undefined}
                          className={cn(
                            "w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl text-left tap",
                            blocked
                              ? "bg-parchment/60 text-stone-500 cursor-not-allowed"
                              : isSelected
                                ? "bg-brick/5 ring-2 ring-inset ring-brick cursor-pointer"
                                : "bg-parchment hover:bg-sand/50 cursor-pointer"
                          )}
                        >
                          <span className={cn(
                            "w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center",
                            isSelected && !blocked ? "bg-brick" : "bg-white ring-1 ring-inset ring-stone-400"
                          )}>
                            {isSelected && !blocked && <span className="w-2 h-2 rounded-full bg-white" />}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[15px] font-semibold text-ink truncate">{m.label}</span>
                              {m.badge && !blocked && <Badge tone={isSelected ? "brick" : "gray"}>{m.badge}</Badge>}
                              {m.available === true && <Check className="w-3.5 h-3.5 flex-shrink-0 text-pine" />}
                              {blocked && <Badge tone="brick">사용 불가</Badge>}
                            </div>
                            {PROVIDERS[provider].metered && (
                              <p className="text-[12px] text-stone-500 tabular-nums mt-0.5">입력 {formatInputPrice(m.inputPrice)}</p>
                            )}
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="text-[11px] text-stone-500">예상 비용</p>
                            <p className={cn("text-[14px] font-bold tabular-nums", isSelected ? "text-brick" : "text-ink")}>
                              {PROVIDERS[provider].metered
                                ? (reviewsText.length > 0 ? `≈ ${formatCost(cost)}` : "–")
                                : "없음"}
                            </p>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <p className="text-[13px] text-stone-500">
                API 키는 서버 환경변수({PROVIDERS[provider].env})에서 읽어요.
              </p>
            </div>
          </Card>

          <Card>
            {existingCount > 0 && (
              <div className="mb-5 space-y-3">
                <p className="text-[15px] text-ink">
                  이 모임에는 질문 <span className="font-bold text-brick">{existingCount}개</span>가 이미 있어요.
                </p>
                <Segmented
                  layoutId="admin-discussion-mode"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: "append", label: "뒤에 이어붙이기" },
                    { value: "replace", label: "새로 덮어쓰기" },
                  ]}
                />
                <p className="text-[13px] text-stone-500">
                  {mode === "append"
                    ? "기존 질문 뒤에 붙이고, 겹치는 질문은 알아서 걸러요."
                    : "기존 질문을 버리고 새로 만든 질문으로 바꿔요."}
                </p>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr] gap-2">
              <button type="button" onClick={() => setPreviewOpen(true)} disabled={!canGenerate} className={btn("gray", "lg")}>
                <Eye className="w-5 h-5" /> 프롬프트 보기
              </button>
              <button type="button" onClick={generate} disabled={generating || !canGenerate} className={btn("primary", "lg")}>
                {generating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
                {generating ? "만드는 중" : existingCount > 0 ? (mode === "append" ? "질문 이어붙이기" : "질문 덮어쓰기") : "질문 만들기"}
              </button>
            </div>
          </Card>
        </>
      )}

      {/* ── 만든 질문 ── */}
      {tab === "list" && (
        discussions.length === 0 ? (
          <Card><EmptyState icon={<Sparkles className="w-6 h-6" />} text="아직 만든 토론 질문이 없어요." /></Card>
        ) : (
          discussions.map((d) => (
            <DiscussionCard key={d.id} d={d} onTogglePublic={togglePublic} onSaveQuestions={saveQuestions} onDelete={deleteDiscussion} />
          ))
        )
      )}

      {/* ── 모임 고르기 ── */}
      <Dialog open={meetingPickerOpen} onOpenChange={setMeetingPickerOpen}>
        <DialogContent className={cn(SHEET, "sm:max-w-2xl max-h-[88vh] flex flex-col")}>
          <DialogHeader>
            <DialogTitle>어떤 모임인가요?</DialogTitle>
          </DialogHeader>
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-500 pointer-events-none" />
            <Input
              placeholder="모임, 책 제목, 날짜로 검색"
              value={meetingSearch}
              onChange={(e) => setMeetingSearch(e.target.value)}
              className="!pl-12"
              autoFocus
            />
          </div>
          <div className="flex-1 overflow-y-auto min-h-0 -mx-2">
            {filteredMeetings.length === 0 ? (
              <EmptyState text="검색 결과가 없어요." />
            ) : (
              filteredMeetings.map((m) => {
                const firstBook = m.books[0] ?? null;
                const isSelected = meetingId === String(m.id);
                const cover = firstBook?.cover_url_hires ?? firstBook?.cover_url ?? null;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => { setMeetingId(String(m.id)); setMeetingPickerOpen(false); }}
                    aria-pressed={isSelected}
                    className={cn(
                      "w-full flex items-center gap-3.5 px-2 py-2.5 rounded-2xl text-left tap cursor-pointer",
                      isSelected ? "bg-brick/8" : "hover:bg-parchment/70"
                    )}
                  >
                    <div className="flex-shrink-0 w-11 h-16 bg-parchment overflow-hidden rounded-lg shadow-[0_1px_4px_rgba(28,26,23,0.12)]">
                      {cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={cover} alt={firstBook!.title} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center"><BookOpen className="w-4 h-4 text-stone-400" /></div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-[16px] font-semibold truncate", isSelected ? "text-brick" : "text-ink")}>{m.title}</p>
                      <p className="text-[13px] text-stone-500 truncate mt-0.5">
                        {format(new Date(m.date), "yyyy년 M월 d일", { locale: ko })}
                        {m.books.length > 0 && ` · ${m.books.map((b) => b.title).join(", ")}`}
                      </p>
                    </div>
                    {isSelected && <Check className="w-5 h-5 text-brick flex-shrink-0" strokeWidth={2.5} />}
                  </button>
                );
              })
            )}
          </div>
          <p className="text-[13px] text-stone-500 text-center">모임 {meetings.length}개 · 최근 날짜 순</p>
        </DialogContent>
      </Dialog>

      {/* ── 프롬프트 미리보기 ── */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className={cn(SHEET, "sm:max-w-2xl max-h-[85vh] flex flex-col")}>
          <DialogHeader>
            <DialogTitle>AI에게 이렇게 보내요</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto min-h-0">
            <pre className="text-[13px] text-ink whitespace-pre-wrap leading-relaxed bg-parchment rounded-2xl p-4 font-sans">
              {promptPreview || "모임을 고르면 프롬프트를 미리 볼 수 있어요."}
            </pre>
          </div>
          <p className="text-[13px] text-stone-500">{PROVIDERS[provider].label} · {model} · 독후감 {selectedIds.size}편</p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
