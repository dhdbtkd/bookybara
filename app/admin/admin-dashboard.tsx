"use client";

import { Bone, ChipSkeleton, ListSkeleton, LoadingRegion, SearchSkeleton, TextBones } from "@/components/content-skeleton";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchChecked } from "@/lib/fetch-checked";
import { usePendingActions } from "@/components/use-pending-actions";
import { toast } from "sonner";
import AdminDiscussionGenerator from "@/components/admin-discussion-generator";
import MemberMultiSelect from "@/components/member-multi-select";
import DatePicker from "@/components/date-picker";
import CategorySelect from "@/components/category-select";
import ConfirmModal from "@/components/confirm-modal";
import { PageHeader, Card, Field, EmptyState, Segmented, Switch, Badge, btn, iconBtn, SHEET } from "@/components/admin-ui";
import Skeleton, { SkeletonTheme } from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import {
  Home, CalendarDays, BookOpen, Users, BookMarked,
  FileText, FileDown, Megaphone, Sparkles, LogOut, Plus, Trash2,
  ChevronDown, ChevronUp, ChevronRight, BookCopy, Check, Search, Loader2, X,
  GripVertical, Shuffle, Pencil, LayoutGrid, Tags,
} from "lucide-react";
import PdfDownloadButton from "@/components/pdf/pdf-download-button";
import { AnimatePresence, Reorder, motion, useDragControls, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { differenceInCalendarDays, format } from "date-fns";
import { ko } from "date-fns/locale";

type Book = { id: number; title: string; author: string; cover_url: string | null; cover_url_hires: string | null; description: string | null; category_id: number | null };
type Category = { id: number; name: string; color: string };
type Member = { id: number; name: string };
type BookBasic = { id: number; title: string; author: string; cover_url: string | null; cover_url_hires: string | null };
type Meeting = {
  summary: string | null;
  id: number; title: string; date: string; location: string | null;
  books: BookBasic[];
  attendees?: { id: number; name: string; member_id: number | null }[];
};
type Review = {
  id: number; author_name: string; content: string; book_id: number; meeting_id: number | null;
  books: { title: string; author: string; cover_url: string | null; cover_url_hires: string | null } | null;
  meetings: { title: string; date: string; location: string | null } | null;
};
type Announcement = { id: number; title: string; content: string; is_pinned: boolean };
type Candidate = { id: number; title: string; author: string; proposed_by: string; status: string; cover_url: string | null; cover_url_hires: string | null; notes: string | null; description: string | null };
type Discussion = { id: number; questions: string; is_public: boolean; meeting_id: number | null; meetings: { title: string } | null };

const MENU = [
  { id: "dashboard", label: "홈", icon: Home },
  { id: "meetings", label: "모임", icon: CalendarDays },
  { id: "books", label: "도서", icon: BookOpen },
  { id: "members", label: "멤버", icon: Users },
  { id: "candidates", label: "도서 후보", icon: BookMarked },
  { id: "reviews", label: "독후감", icon: FileText },
  { id: "announcements", label: "공지", icon: Megaphone },
  { id: "discussion", label: "토론 질문 AI", icon: Sparkles },
  { id: "pdf", label: "PDF 만들기", icon: FileDown },
] as const;

type SectionId = (typeof MENU)[number]["id"];

type SourceKey = "kakao" | "naver" | "google";
type CoverKey = SourceKey | "kyobo";
type BookSources = {
  kakao: { thumbnail: string | null; description: string | null };
  naver: { hiresUrl: string | null; description: string | null } | null;
  naverKeyMissing: boolean;
  naverError?: string;
  google: { hiresUrl: string | null; description: string | null } | null;
  kyobo: { hiresUrl: string | null } | null;
};
type SearchHit = { title: string; authors: string[]; thumbnail: string | null; description: string | null; isbn: string };

type SaveState = "idle" | "saving" | "saved" | "error";

function useAutoSave<T extends unknown[]>(save: (...args: T) => Promise<void>, delay: number) {
  const [state, setState] = useState<SaveState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sequence = useRef(0);
  const queue = useRef(Promise.resolve());

  function schedule(...args: T) {
    const revision = ++sequence.current;
    clearTimeout(timer.current);
    setState("saving");
    timer.current = setTimeout(() => {
      // Write successive edits in order even when the previous response is slow.
      queue.current = queue.current.then(async () => {
        if (revision !== sequence.current) return;
        try {
          await save(...args);
          if (revision === sequence.current) setState("saved");
        } catch {
          if (revision === sequence.current) {
            setState("error");
            toast.error("저장하지 못했습니다. 다시 시도해주세요.");
          }
        }
      });
    }, delay);
  }

  return [schedule, state] as const;
}

export default function AdminDashboard() {
  const router = useRouter();
  const { pending, run } = usePendingActions();
  const [refreshing, startRefresh] = useTransition();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") as SectionId | null;
  const active: SectionId = tabParam && MENU.some((m) => m.id === tabParam) ? tabParam : "dashboard";

  function handleSetActive(id: SectionId) {
    window.history.replaceState(null, "", `/admin?tab=${id}`);
  }

  const reduceMotion = useReducedMotion();
  // 화면 안에서 위치가 옮겨가는 표시자 — Apple 의 이동 기본값(감쇠 1.0, 응답 0.4)에 맞춘다.
  const navTransition = reduceMotion
    ? { duration: 0 }
    : ({ type: "spring", bounce: 0, duration: 0.4 } as const);
  const activeMenu = MENU.find((m) => m.id === active) ?? MENU[0];

  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [discussions, setDiscussions] = useState<Discussion[]>([]);

  const [bookForm, setBookForm] = useState({ title: "", author: "", cover_url: "", cover_url_hires: "", description: "", category_id: "", isbn: "" });
  const [bookSearch, setBookSearch] = useState("");
  const [bookSearchResults, setBookSearchResults] = useState<{ title: string; authors: string[]; thumbnail: string | null; description: string | null; isbn: string }[]>([]);
  const [bookSearching, setBookSearching] = useState(false);
  const [bookSearchOpen, setBookSearchOpen] = useState(false);
  const [bookDetailFetching, setBookDetailFetching] = useState(false);
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{ title: string; description?: string; onConfirm: () => Promise<void> } | null>(null);
  function openConfirm(title: string, description: string, onConfirm: () => Promise<void>) {
    setConfirmModal({ title, description, onConfirm });
  }
  const [bookSources, setBookSources] = useState<BookSources | null>(null);
  const [selectedCoverSource, setSelectedCoverSource] = useState<SourceKey | "kyobo">("kakao");
  const [selectedDescSource, setSelectedDescSource] = useState<SourceKey>("kakao");
  const bookLookup = useRef(0);
  const bookSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryColor, setNewCategoryColor] = useState("#6B7280");
  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(null);
  const [editCategoryForm, setEditCategoryForm] = useState({ name: "", color: "#6B7280" });
  const [newMemberName, setNewMemberName] = useState("");
  const [meetingForm, setMeetingForm] = useState({ title: "", date: "", location: "", book_ids: [] as number[] });
  const [meetingAttendees, setMeetingAttendees] = useState<number[]>([]);
  const [annForm, setAnnForm] = useState({ title: "", content: "", is_pinned: false });
  const [newMeetingBookModalOpen, setNewMeetingBookModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadSequence = useRef(0);
  async function loadAll() {
    const sequence = ++loadSequence.current;
    try {
      const [b, cat, mem, m, r, a, c, d] = await Promise.all([
        fetchChecked("/api/books").then((r) => r.json()),
        fetchChecked("/api/categories").then((r) => r.json()),
        fetchChecked("/api/members").then((r) => r.json()),
        fetchChecked("/api/meetings").then((r) => r.json()),
        fetchChecked("/api/reviews").then((r) => r.json()),
        fetchChecked("/api/announcements").then((r) => r.json()),
        fetchChecked("/api/candidates").then((r) => r.json()),
        fetchChecked("/api/discussion").then((r) => r.json()),
      ]);
      if (loadSequence.current !== sequence) return;
      setBooks(b); setCategories(cat); setMembers(mem); setMeetings(m);
      setReviews(r); setAnnouncements(a); setCandidates(c); setDiscussions(d);
    } catch {
      toast.error("데이터를 불러오지 못했습니다. 새로고침해주세요.");
    } finally {
      // 실패해도 스켈레톤에 갇히지 않게 한다
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  const loggingOut = pending.has("logout") || refreshing;

  async function logout() {
    await fetchChecked("/api/admin/logout", { method: "POST" });
    startRefresh(() => router.refresh());
  }

  // ── Categories ──
  async function addCategory() {
    if (!newCategoryName.trim()) return;
    await fetchChecked("/api/categories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newCategoryName, color: newCategoryColor }) });
    toast.success("카테고리 추가 완료"); setNewCategoryName(""); setNewCategoryColor("#6B7280"); await loadAll();
  }
  async function deleteCategory(id: number) {
    openConfirm("카테고리 삭제", "카테고리를 삭제할까요?", async () => {
      await fetchChecked(`/api/categories/${id}`, { method: "DELETE" });
      toast.success("삭제 완료"); await loadAll();
    });
  }
  async function updateCategory(id: number) {
    if (!editCategoryForm.name.trim()) return;
    await fetchChecked(`/api/categories/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: editCategoryForm.name, color: editCategoryForm.color }) });
    toast.success("수정 완료"); setEditingCategoryId(null); await loadAll();
  }

  // ── Books ──
  function handleBookSearchChange(q: string) {
    const revision = ++bookLookup.current;
    setBookDetailFetching(false);
    setBookSearch(q);
    setBookSearchOpen(true);
    if (bookSearchTimer.current) clearTimeout(bookSearchTimer.current);
    if (!q.trim()) { setBookSearchResults([]); setBookSearching(false); return; }
    setBookSearching(true);
    bookSearchTimer.current = setTimeout(async () => {
      try {
        const res = await fetchChecked(`/api/search-book?query=${encodeURIComponent(q)}`);
        const data = await res.json();
        if (bookLookup.current === revision) setBookSearchResults(Array.isArray(data) ? data : []);
      } catch {
        if (bookLookup.current === revision) {
          setBookSearchResults([]);
          toast.error("도서를 검색하지 못했습니다.");
        }
      } finally {
        if (bookLookup.current === revision) setBookSearching(false);
      }
    }, 400);
  }

  async function selectBookFromSearch(book: { title: string; authors: string[]; thumbnail: string | null; description: string | null; isbn: string }) {
    const revision = ++bookLookup.current;
    setBookSearching(false);
    setBookDetailFetching(false);
    setBookForm((p) => ({
      ...p,
      title: book.title,
      author: book.authors.join(", "),
      cover_url: book.thumbnail ?? "",
      cover_url_hires: "",
      description: book.description ?? "",
      isbn: book.isbn ?? "",
    }));
    setBookSearch(book.title);
    setBookSearchOpen(false);
    setBookSearchResults([]);
    setBookSources(null);
    setSelectedCoverSource("kakao");
    setSelectedDescSource("kakao");

    if (!book.isbn) return;
    setBookDetailFetching(true);
    try {
      const res = await fetch(`/api/book-detail?isbn=${encodeURIComponent(book.isbn)}`);
      if (res.ok) {
        const data = await res.json();
        if (revision !== bookLookup.current) return;
        setBookSources({
          kakao: { thumbnail: book.thumbnail, description: book.description },
          naver: data.naver,
          naverKeyMissing: !!data.naverKeyMissing,
          naverError: data.naverError,
          google: data.google,
          kyobo: data.kyobo,
        });
        // 이미지 기본값: 교보 → 네이버 → 구글 → 카카오
        const imgPriority: (SourceKey | "kyobo")[] = ["kyobo", "naver", "google", "kakao"];
        const bestImg = imgPriority.find((s) => {
          if (s === "kakao") return !!book.thumbnail;
          if (s === "kyobo") return !!data.kyobo?.hiresUrl;
          return !!(data[s as "naver" | "google"]?.hiresUrl);
        }) ?? "kakao";
        // 소개 기본값: 네이버 → 구글 → 카카오
        const descPriority: SourceKey[] = ["naver", "google", "kakao"];
        const bestDesc = descPriority.find((s) =>
          s === "kakao" ? !!book.description : !!(data[s as "naver" | "google"]?.description)
        ) ?? "kakao";
        setSelectedCoverSource(bestImg);
        setSelectedDescSource(bestDesc);
        const hiresUrl =
          bestImg === "kakao" ? "" :
          bestImg === "kyobo" ? (data.kyobo?.hiresUrl ?? "") :
          (data[bestImg as "naver" | "google"]?.hiresUrl ?? "");
        setBookForm((p) => ({
          ...p,
          cover_url_hires: hiresUrl,
          description:
            bestDesc === "kakao"
              ? (book.description ?? "")
              : (data[bestDesc]?.description ?? book.description ?? ""),
        }));
      }
    } catch {
      // 실패 시 카카오 기본값 유지
    } finally {
      if (revision === bookLookup.current) setBookDetailFetching(false);
    }
  }

  async function addBook() {
    const body = { ...bookForm, category_id: bookForm.category_id ? Number(bookForm.category_id) : null };
    await fetchChecked("/api/books", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    toast.success("책 등록 완료"); setBookForm({ title: "", author: "", cover_url: "", cover_url_hires: "", description: "", category_id: "", isbn: "" }); setBookSearch(""); setBookSearchResults([]); setBookSources(null); setSelectedCoverSource("kakao"); setSelectedDescSource("kakao"); setBookModalOpen(false); await loadAll();
  }
  async function deleteBook(id: number) {
    openConfirm("도서 삭제", "책을 삭제하면 관련 독후감도 삭제됩니다.", async () => {
      await fetchChecked(`/api/books/${id}`, { method: "DELETE" });
      toast.success("삭제 완료"); await loadAll();
    });
  }

  // ── Members ──
  async function addMember() {
    if (!newMemberName.trim()) return;
    await fetchChecked("/api/members", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newMemberName }) });
    toast.success("멤버 추가 완료"); setNewMemberName(""); await loadAll();
  }
  async function deleteMember(id: number) {
    openConfirm("멤버 삭제", "멤버를 삭제할까요?", async () => {
      await fetchChecked(`/api/members/${id}`, { method: "DELETE" });
      toast.success("삭제 완료"); await loadAll();
    });
  }

  // ── Meetings ──
  async function addMeeting() {
    const body = { title: meetingForm.title, date: meetingForm.date, location: meetingForm.location || null, book_ids: meetingForm.book_ids };
    const res = await fetchChecked("/api/meetings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const meeting = await res.json();
    let attendeesSaved = true;
    if (meetingAttendees.length > 0) {
      await fetchChecked(`/api/meetings/${meeting.id}/attendees`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ member_ids: meetingAttendees }) }).catch(() => { attendeesSaved = false; });
    }
    if (attendeesSaved) toast.success("일정 등록 완료");
    else toast.error("모임은 등록됐지만 참석자를 저장하지 못했어요. 모임에서 참석자를 다시 선택해주세요.");
    setMeetingForm({ title: "", date: "", location: "", book_ids: [] });
    setMeetingAttendees([]);
    await loadAll();
  }
  async function deleteMeeting(id: number) {
    openConfirm("모임 삭제", "모임을 삭제할까요?", async () => {
      await fetchChecked(`/api/meetings/${id}`, { method: "DELETE" });
      toast.success("삭제 완료"); await loadAll();
    });
  }
  async function saveMeetingInfo(id: number, fields: { title?: string; date?: string }) {
    await fetchChecked(`/api/meetings/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) });
    await loadAll();
  }
  async function saveMeetingSummary(id: number, summary: string) {
    await fetchChecked(`/api/meetings/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ summary }) });
    await loadAll();
  }
  async function saveMeetingBooks(meetingId: number, bookIds: number[]) {
    await fetchChecked(`/api/meetings/${meetingId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ book_ids: bookIds }) });
    await loadAll();
  }
  async function saveMeetingAttendees(meetingId: number, memberIds: number[]) {
    await fetchChecked(`/api/meetings/${meetingId}/attendees`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ member_ids: memberIds }) });
    await loadAll();
  }

  // ── Announcements ──
  async function addAnn() {
    await fetchChecked("/api/announcements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(annForm) });
    toast.success("공지 등록 완료"); setAnnForm({ title: "", content: "", is_pinned: false }); await loadAll();
  }
  async function deleteAnn(id: number) {
    openConfirm("공지 삭제", "공지를 삭제할까요?", async () => {
      await fetchChecked(`/api/announcements/${id}`, { method: "DELETE" });
      toast.success("삭제 완료"); await loadAll();
    });
  }

  // ── Candidates ──
  const [candidateModalOpen, setCandidateModalOpen] = useState(false);
  // null 이면 새로 등록, 숫자면 그 후보를 고친다. 같은 시트를 같이 쓴다.
  const [editingCandidateId, setEditingCandidateId] = useState<number | null>(null);
  const [candidateForm, setCandidateForm] = useState({ title: "", author: "", proposed_by: "", notes: "", cover_url: "", cover_url_hires: "", description: "" });
  const [candidateSearch, setCandidateSearch] = useState("");
  const [candidateSearchResults, setCandidateSearchResults] = useState<{ title: string; authors: string[]; thumbnail: string | null; description: string | null; isbn: string }[]>([]);
  const [candidateSearching, setCandidateSearching] = useState(false);
  const [candidateSearchOpen, setCandidateSearchOpen] = useState(false);
  const candidateLookup = useRef(0);
  const candidateSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [candidateSources, setCandidateSources] = useState<BookSources | null>(null);
  const [candidateCoverSource, setCandidateCoverSource] = useState<SourceKey | "kyobo">("kakao");
  const [candidateDescSource, setCandidateDescSource] = useState<SourceKey>("kakao");
  const [candidateDetailFetching, setCandidateDetailFetching] = useState(false);

  function handleCandidateSearchChange(q: string) {
    const revision = ++candidateLookup.current;
    setCandidateDetailFetching(false);
    setCandidateSearch(q);
    setCandidateSearchOpen(true);
    if (candidateSearchTimer.current) clearTimeout(candidateSearchTimer.current);
    if (!q.trim()) { setCandidateSearchResults([]); setCandidateSearching(false); return; }
    setCandidateSearching(true);
    candidateSearchTimer.current = setTimeout(async () => {
      try {
        const res = await fetchChecked(`/api/search-book?query=${encodeURIComponent(q)}`);
        const data = await res.json();
        if (candidateLookup.current === revision) setCandidateSearchResults(Array.isArray(data) ? data : []);
      } catch {
        if (candidateLookup.current === revision) {
          setCandidateSearchResults([]);
          toast.error("도서를 검색하지 못했습니다.");
        }
      } finally {
        if (candidateLookup.current === revision) setCandidateSearching(false);
      }
    }, 400);
  }

  async function selectCandidateFromSearch(book: { title: string; authors: string[]; thumbnail: string | null; description: string | null; isbn: string }) {
    const revision = ++candidateLookup.current;
    setCandidateSearching(false);
    setCandidateDetailFetching(false);
    setCandidateForm((p) => ({ ...p, title: book.title, author: book.authors.join(", "), cover_url: book.thumbnail ?? "", cover_url_hires: "", description: book.description ?? "" }));
    setCandidateSearch(book.title);
    setCandidateSearchOpen(false);
    setCandidateSearchResults([]);
    setCandidateSources(null);
    setCandidateCoverSource("kakao");
    setCandidateDescSource("kakao");

    if (!book.isbn) return;
    setCandidateDetailFetching(true);
    try {
      const res = await fetch(`/api/book-detail?isbn=${encodeURIComponent(book.isbn)}`);
      if (res.ok) {
        const data = await res.json();
        if (revision !== candidateLookup.current) return;
        setCandidateSources({
          kakao: { thumbnail: book.thumbnail, description: book.description },
          naver: data.naver,
          naverKeyMissing: !!data.naverKeyMissing,
          naverError: data.naverError,
          google: data.google,
          kyobo: data.kyobo,
        });
        const imgPriority: (SourceKey | "kyobo")[] = ["kyobo", "naver", "google", "kakao"];
        const bestImg = imgPriority.find((s) => {
          if (s === "kakao") return !!book.thumbnail;
          if (s === "kyobo") return !!data.kyobo?.hiresUrl;
          return !!(data[s as "naver" | "google"]?.hiresUrl);
        }) ?? "kakao";
        const descPriority: SourceKey[] = ["naver", "google", "kakao"];
        const bestDesc = descPriority.find((s) =>
          s === "kakao" ? !!book.description : !!(data[s as "naver" | "google"]?.description)
        ) ?? "kakao";
        setCandidateCoverSource(bestImg);
        setCandidateDescSource(bestDesc);
        const hiresUrl = bestImg === "kakao" ? "" : bestImg === "kyobo" ? (data.kyobo?.hiresUrl ?? "") : (data[bestImg as "naver" | "google"]?.hiresUrl ?? "");
        setCandidateForm((p) => ({
          ...p,
          cover_url_hires: hiresUrl,
          description: bestDesc === "kakao" ? (book.description ?? "") : (data[bestDesc]?.description ?? book.description ?? ""),
        }));
      }
    } catch { /* 실패 시 카카오 기본값 유지 */ }
    finally { if (revision === candidateLookup.current) setCandidateDetailFetching(false); }
  }

  function openCandidateEdit(c: Candidate) {
    setEditingCandidateId(c.id);
    setCandidateForm({
      title: c.title, author: c.author, proposed_by: c.proposed_by, notes: c.notes ?? "",
      cover_url: c.cover_url ?? "", cover_url_hires: c.cover_url_hires ?? "", description: c.description ?? "",
    });
    setCandidateModalOpen(true);
  }

  async function addCandidate() {
    if (!candidateForm.title.trim() || !candidateForm.author.trim() || !candidateForm.proposed_by.trim()) {
      toast.error("제목, 저자, 제안자는 필수입니다."); return;
    }
    const editing = editingCandidateId !== null;
    // PATCH 는 받은 값을 그대로 쓴다. 등록(POST)과 똑같이 다듬어서 보낸다.
    const body = editing
      ? Object.fromEntries(Object.entries(candidateForm).map(([k, v]) => [k, v.trim() || null]))
      : candidateForm;
    await fetchChecked(editing ? `/api/candidates/${editingCandidateId}` : "/api/candidates", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    toast.success(editing ? "후보 도서를 고쳤어요" : "후보 도서 등록 완료");
    setCandidateModalOpen(false);
    resetCandidateModal();
    await loadAll();
  }

  function deleteCandidate(id: number) {
    openConfirm("후보 삭제", "이 후보 도서를 목록에서 지울까요?", async () => {
      await fetchChecked(`/api/candidates/${id}`, { method: "DELETE" });
      toast.success("삭제 완료");
      setCandidateModalOpen(false);
      resetCandidateModal();
      await loadAll();
    });
  }

  async function updateCandidateStatus(id: number, status: string) {
    await fetchChecked(`/api/candidates/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    toast.success("상태 변경 완료"); await loadAll();
  }

  // ── Reviews ──
  const [reviewView, setReviewView] = useState<"gathering" | "book" | "member">("gathering");
  const [editingReview, setEditingReview] = useState<{ id: number; author_name: string; content: string } | null>(null);

  async function deleteReview(id: number) {
    openConfirm("독후감 삭제", "독후감을 삭제할까요?", async () => {
      await fetchChecked(`/api/reviews/${id}`, { method: "DELETE" });
      toast.success("삭제 완료"); await loadAll();
    });
  }

  async function saveReview() {
    if (!editingReview) return;
    await fetchChecked(`/api/reviews/${editingReview.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ author_name: editingReview.author_name, content: editingReview.content }),
    });
    toast.success("수정 완료"); setEditingReview(null); await loadAll();
  }

  const today = new Date().toISOString().split("T")[0];
  const upcomingMeetings = meetings.filter((m) => m.date >= today);
  const selectedNewMeetingBooks = books.filter((b) => meetingForm.book_ids.includes(b.id));
  const nextMeeting = [...upcomingMeetings].sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
  const [candidateFilter, setCandidateFilter] = useState<"all" | "pending" | "selected" | "rejected">("all");
  const [moreOpen, setMoreOpen] = useState(false);

  function resetBookModal() {
    ++bookLookup.current;
    setBookDetailFetching(false);
    setBookSearching(false);
    setBookForm({ title: "", author: "", cover_url: "", cover_url_hires: "", description: "", category_id: "", isbn: "" });
    setBookSearch(""); setBookSearchResults([]); setBookSearchOpen(false);
    setBookSources(null); setSelectedCoverSource("kakao"); setSelectedDescSource("kakao");
  }
  function resetCandidateModal() {
    ++candidateLookup.current;
    setCandidateDetailFetching(false);
    setCandidateSearching(false);
    setEditingCandidateId(null);
    setCandidateForm({ title: "", author: "", proposed_by: "", notes: "", cover_url: "", cover_url_hires: "", description: "" });
    setCandidateSearch(""); setCandidateSearchResults([]); setCandidateSearchOpen(false);
    setCandidateSources(null); setCandidateCoverSource("kakao"); setCandidateDescSource("kakao");
  }

  // 독후감 한 줄. 컴포넌트로 감싸면 렌더마다 새 타입이 되어 편집 중인 칸이 포커스를 잃는다.
  function reviewRow(r: Review) {
    const isEditing = editingReview?.id === r.id;
    if (isEditing) {
      return (
        <div key={r.id} className="toss-inset rounded-2xl bg-parchment p-4 space-y-3">
          <Input
            className="sm:max-w-56"
            value={editingReview!.author_name}
            onChange={(e) => setEditingReview((p) => p && ({ ...p, author_name: e.target.value }))}
            placeholder="작성자"
            aria-label="작성자"
          />
          <Textarea
            rows={5}
            className="resize-none"
            value={editingReview!.content}
            onChange={(e) => setEditingReview((p) => p && ({ ...p, content: e.target.value }))}
            aria-label="독후감 내용"
          />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditingReview(null)} className={btn("gray", "sm", "bg-white")}>취소</button>
            <button type="button" disabled={pending.has("review")} onClick={() => run("review", "독후감 저장 중", saveReview)} className={btn("primary", "sm")}>{pending.has("review") ? "저장 중…" : "저장"}</button>
          </div>
        </div>
      );
    }
    return (
      <div key={r.id} className="flex items-start gap-3 px-2 md:px-3 py-3.5 rounded-2xl hover:bg-parchment/60">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[15px] font-semibold text-ink">{r.author_name}</span>
            {r.books && <span className="text-[13px] text-stone-500 truncate">{r.books.title}</span>}
          </div>
          <p className="text-[14px] text-stone-600 line-clamp-2 leading-relaxed mt-1">{r.content}</p>
        </div>
        <div className="flex flex-shrink-0 -mr-1">
          <button
            onClick={() => setEditingReview({ id: r.id, author_name: r.author_name, content: r.content })}
            className={iconBtn()}
            aria-label="독후감 수정"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button onClick={() => deleteReview(r.id)} className={iconBtn("danger")} aria-label="독후감 삭제">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <SkeletonTheme baseColor="#F0EAE0" highlightColor="#F8F4EF">
    <ConfirmModal
      open={!!confirmModal}
      title={confirmModal?.title ?? ""}
      description={confirmModal?.description}
      confirmLabel="삭제"
      destructive
      onConfirm={async () => { await confirmModal?.onConfirm(); setConfirmModal(null); }}
      onCancel={() => setConfirmModal(null)}
    />
    {/* 뷰포트 전체 너비로 탈출 (max-w-4xl 컨테이너 이탈) */}
    <div
      className="admin-shell toss flex items-start -mt-4 md:-mt-8"
      style={{ width: "100vw", marginLeft: "calc(50% - 50vw)", minHeight: "calc(100vh - 3.5rem)" }}
    >
      {/* ── Sidebar ── */}
      <aside className="hidden md:flex w-60 sticky top-14 h-[calc(100vh-3.5rem)] flex-col flex-shrink-0 bg-white/75 backdrop-blur-xl border-r border-sand/70">
        <div className="px-6 pt-7 pb-6">
          <p className="text-[13px] font-semibold text-stone-500">책피바라</p>
          <p className="text-[20px] font-bold text-ink tracking-tight mt-0.5">관리자</p>
        </div>

        <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto">
          {MENU.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => handleSetActive(id)}
              aria-current={active === id ? "page" : undefined}
              className={cn(
                "relative w-full text-left flex items-center gap-3 h-11 px-3 rounded-xl text-[15px] tap cursor-pointer",
                active === id
                  ? "text-brick font-semibold"
                  : "text-stone-700 font-medium hover:bg-parchment"
              )}
            >
              {active === id && (
                <motion.span
                  layoutId="admin-sidebar-active"
                  className="absolute inset-0 rounded-xl bg-brick/8"
                  transition={navTransition}
                />
              )}
              <Icon className="relative w-5 h-5 flex-shrink-0" />
              <span className="relative">{label}</span>
            </button>
          ))}
        </nav>

        <div className="p-3">
          <button
            disabled={loggingOut} onClick={() => run("logout", "로그아웃 중", logout)}
            className="w-full flex items-center gap-3 h-11 px-3 text-[15px] font-medium text-stone-500 hover:text-ink hover:bg-parchment rounded-xl tap cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            {loggingOut ? "로그아웃 중…" : "로그아웃"}
          </button>
        </div>
      </aside>

      {/* ── Main content ── */}
      <main className="flex-1 min-w-0 pb-32 md:pb-16">

        {/* 모바일 상단 바. 고정하지 않는다 — 사이트 헤더가 스크롤에 숨을 때 빈 띠가 생긴다.
            상시 이동은 아래 탭 바가 맡는다. */}
        <div className="md:hidden flex items-center justify-between px-5 h-12">
          <p className="text-[14px] font-semibold text-stone-500">책피바라 관리자</p>
          <button disabled={loggingOut} onClick={() => run("logout", "로그아웃 중", logout)} className={iconBtn("default", "-mr-2")} aria-label={loggingOut ? "로그아웃 중" : "로그아웃"}>
            {loggingOut ? <Loader2 className="w-5 h-5 animate-spin" /> : <LogOut className="w-5 h-5" />}
          </button>
        </div>

        {/* 탭 전환 진입. JS 로 감추지 않고 CSS 로만 — 하이드레이션 전 빈 화면을 피한다. */}
        <div
          key={active}
          className="w-full max-w-3xl mx-auto px-4 md:px-10 pt-1 md:pt-8 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-200"
        >

        {/* ── 홈 ── */}
        {active === "dashboard" && (
          <div className="space-y-4">
            <PageHeader
              title="책피바라 관리"
              description={format(new Date(), "M월 d일 EEEE", { locale: ko })}
            />

            {/* 다음 모임 */}
            <Card>
              {loading ? (
                <div>
                  <Skeleton width={72} height={16} />
                  <Skeleton width={180} height={34} style={{ marginTop: 8 }} />
                  <Skeleton height={68} borderRadius={16} style={{ marginTop: 20 }} />
                </div>
              ) : nextMeeting ? (() => {
                const dday = differenceInCalendarDays(new Date(nextMeeting.date + "T00:00:00"), new Date());
                return (
                  <button type="button" onClick={() => handleSetActive("meetings")} className="w-full text-left cursor-pointer group">
                    <p className="text-[14px] font-semibold text-stone-500">다음 모임</p>
                    <p className="mt-1 text-[28px] font-bold text-ink tracking-tight">
                      {dday <= 0 ? "오늘 모여요" : <><span className="text-brick">{dday}일</span> 남았어요</>}
                    </p>
                    <div className="mt-5 flex items-center gap-4 rounded-2xl bg-parchment p-3 pr-4 group-hover:bg-sand/50 transition-colors">
                      <CoverStack books={nextMeeting.books} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[16px] font-semibold text-ink truncate">{nextMeeting.title}</p>
                        <p className="text-[14px] text-stone-600 mt-0.5 truncate">
                          {format(new Date(nextMeeting.date + "T00:00:00"), "M월 d일 (EEE)", { locale: ko })}
                          {nextMeeting.location && ` · ${nextMeeting.location}`}
                        </p>
                      </div>
                      <ChevronRight className="w-5 h-5 text-stone-400 flex-shrink-0" />
                    </div>
                  </button>
                );
              })() : (
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[14px] font-semibold text-stone-500">다음 모임</p>
                    <p className="mt-1 text-[22px] font-bold text-ink tracking-tight">예정된 모임이 없어요</p>
                  </div>
                  <button type="button" onClick={() => handleSetActive("meetings")} className={btn("weak", "md")}>
                    <Plus className="w-4 h-4" /> 만들기
                  </button>
                </div>
              )}
            </Card>

            {/* 숫자 */}
            <div className="grid grid-cols-2 gap-3 md:gap-4">
              {([
                { label: "도서", value: books.length, unit: "권", tab: "books" },
                { label: "멤버", value: members.length, unit: "명", tab: "members" },
                { label: "독후감", value: reviews.length, unit: "편", tab: "reviews" },
                { label: "공지", value: announcements.length, unit: "개", tab: "announcements" },
              ] as const).map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => handleSetActive(s.tab)}
                  className="bg-white rounded-[24px] p-5 text-left tap cursor-pointer hover:bg-white/80"
                >
                  <span className="flex items-center justify-between text-[14px] font-semibold text-stone-500">
                    {s.label}
                    <ChevronRight className="w-4 h-4 text-stone-400" />
                  </span>
                  <span className="block mt-2 text-[26px] font-bold text-ink tabular-nums tracking-tight">
                    {loading ? <Skeleton width={56} /> : <>{s.value}<span className="text-[17px] font-semibold text-stone-500 ml-0.5">{s.unit}</span></>}
                  </span>
                </button>
              ))}
            </div>

            {/* 도서 후보 */}
            <Card
              title="도서 후보"
              action={<button type="button" onClick={() => handleSetActive("candidates")} className={btn("gray", "sm")}>보기</button>}
            >
              {(() => {
                if (loading) return <LoadingRegion label="후보 도서 현황"><TextBones /></LoadingRegion>;
                const rows = [
                  { label: "선정", status: "selected", bar: "bg-pine", dot: "bg-pine" },
                  { label: "대기", status: "pending", bar: "bg-stone-400", dot: "bg-stone-400" },
                  { label: "탈락", status: "rejected", bar: "bg-brick/60", dot: "bg-brick/60" },
                ].map((r) => ({ ...r, count: candidates.filter((c) => c.status === r.status).length }));
                const total = candidates.length;
                return (
                  <>
                    <div className="flex h-3 rounded-full overflow-hidden bg-parchment gap-0.5">
                      {total > 0 && rows.map((r) => r.count > 0 && (
                        <div key={r.status} className={cn("h-full", r.bar)} style={{ width: `${(r.count / total) * 100}%` }} />
                      ))}
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-2">
                      {rows.map((r) => (
                        <div key={r.status}>
                          <p className="flex items-center gap-1.5 text-[13px] font-medium text-stone-500">
                            <span className={cn("w-2 h-2 rounded-full", r.dot)} />{r.label}
                          </p>
                          <p className="text-[18px] font-bold text-ink tabular-nums mt-0.5">{r.count}권</p>
                        </div>
                      ))}
                    </div>
                  </>
                );
              })()}
            </Card>

            {/* 그 뒤 모임 */}
            {upcomingMeetings.length > 1 && (
              <Card title="다가오는 모임">
                <div className="-mx-2 md:-mx-3">
                  {[...upcomingMeetings].sort((a, b) => a.date.localeCompare(b.date)).slice(1, 4).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSetActive("meetings")}
                      className="w-full flex items-center gap-3.5 px-2 md:px-3 py-3 rounded-2xl hover:bg-parchment/60 text-left cursor-pointer tap"
                    >
                      <DateTile date={m.date} highlight />
                      <div className="min-w-0 flex-1">
                        <p className="text-[16px] font-semibold text-ink truncate">{m.title}</p>
                        <p className="text-[13px] text-stone-500 truncate mt-0.5">{m.books.map((b) => b.title).join(" · ") || "책 미정"}</p>
                      </div>
                      <ChevronRight className="w-5 h-5 text-stone-400 flex-shrink-0" />
                    </button>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}

        {/* ── 모임 ── */}
        {active === "meetings" && (
          <div className="space-y-4">
            <PageHeader title="모임" description="모임 일정을 만들고, 참석자와 읽는 책을 관리해요." />

            <Card title="새 모임 만들기">
              <form onSubmit={(e) => { e.preventDefault(); void run("addMeeting", "모임 등록 중", addMeeting); }} className="space-y-5">
                <Field label="모임 이름">
                  <Input value={meetingForm.title} onChange={(e) => setMeetingForm((p) => ({ ...p, title: e.target.value }))} placeholder="예: 3월 독서모임" />
                </Field>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-3">
                  <Field label="날짜">
                    <DatePicker value={meetingForm.date} onChange={(v) => setMeetingForm((p) => ({ ...p, date: v }))} />
                  </Field>
                  <Field label="장소" hint="선택">
                    <Input value={meetingForm.location} onChange={(e) => setMeetingForm((p) => ({ ...p, location: e.target.value }))} placeholder="어디서 만나요?" />
                  </Field>
                </div>
                <Field label="읽는 책" hint="선택">
                  {loading ? <ChipSkeleton label="모임 도서" /> : <BookChips
                    books={selectedNewMeetingBooks}
                    onRemove={(id) => setMeetingForm((p) => ({ ...p, book_ids: p.book_ids.filter((x) => x !== id) }))}
                    onOpen={() => setNewMeetingBookModalOpen(true)}
                  />}
                </Field>
                <Field label="참석자" hint="선택">
                  {loading ? <ChipSkeleton label="멤버" /> : <MemberMultiSelect members={members} selected={meetingAttendees} onChange={setMeetingAttendees} />}
                </Field>
                <button type="submit" disabled={pending.has("addMeeting") || !meetingForm.title.trim() || !meetingForm.date} className={btn("primary", "lg", "w-full")}>
                  {pending.has("addMeeting") ? "등록 중…" : "모임 만들기"}
                </button>
              </form>
            </Card>

            <Card title={<>모임 <span className="text-brick tabular-nums">{loading ? <Skeleton width={18} /> : meetings.length}</span></>}>
              {loading ? <ListSkeleton label="모임" /> : meetings.length === 0 ? (
                <EmptyState icon={<CalendarDays className="w-6 h-6" />} text="아직 만든 모임이 없어요." />
              ) : (
                <div className="-mx-2 md:-mx-3 space-y-1">
                  {meetings.map((m) => (
                    <MeetingAdminRow
                      key={m.id}
                      meeting={m}
                      members={members}
                      books={books}
                      upcoming={m.date >= today}
                      onDelete={() => deleteMeeting(m.id)}
                      onSaveInfo={(fields) => saveMeetingInfo(m.id, fields)}
                      onSaveSummary={(s) => saveMeetingSummary(m.id, s)}
                      onSaveAttendees={(ids) => saveMeetingAttendees(m.id, ids)}
                      onSaveBooks={(bookIds) => saveMeetingBooks(m.id, bookIds)}
                    />
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {/* ── 도서 ── */}
        {active === "books" && (
          <div className="space-y-4">
            <PageHeader
              title="도서"
              description="모임에서 읽을 책과 카테고리를 관리해요."
              action={
                <>
                  <button type="button" onClick={() => setCategoryModalOpen(true)} className={btn("gray", "md", "bg-white")}>
                    <Tags className="w-4 h-4" /> 카테고리
                  </button>
                  <button type="button" onClick={() => setBookModalOpen(true)} className={btn("primary", "md")}>
                    <Plus className="w-4 h-4" /> 도서 등록
                  </button>
                </>
              }
            />

            <Card title={<>도서 <span className="text-brick tabular-nums">{loading ? <Skeleton width={18} /> : books.length}</span></>}>
              {loading ? (
                <div className="space-y-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3.5">
                      <Skeleton width={44} height={64} borderRadius={8} />
                      <div className="flex-1">
                        <Skeleton width="55%" height={16} />
                        <Skeleton width="30%" height={13} style={{ marginTop: 6 }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : books.length === 0 ? (
                <EmptyState
                  icon={<BookOpen className="w-6 h-6" />}
                  text="아직 등록한 도서가 없어요."
                  action={<button type="button" onClick={() => setBookModalOpen(true)} className={btn("weak", "md")}>첫 도서 등록하기</button>}
                />
              ) : (
                <div className="-mx-2 md:-mx-3 space-y-1">
                  {books.map((b) => (
                    <BookAdminRow
                      key={b.id}
                      book={b}
                      categories={categories}
                      onDelete={() => deleteBook(b.id)}
                      onSave={async (updates) => {
                        await fetchChecked(`/api/books/${b.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(updates) });
                        await loadAll();
                      }}
                    />
                  ))}
                </div>
              )}
            </Card>

            {/* 카테고리 시트 */}
            <Dialog open={categoryModalOpen} onOpenChange={setCategoryModalOpen}>
              <DialogContent className={cn(SHEET, "sm:max-w-md")}>
                <DialogHeader>
                  <DialogTitle>카테고리</DialogTitle>
                </DialogHeader>
                <form onSubmit={(e) => { e.preventDefault(); void run("addCategory", "카테고리 추가 중", addCategory); }} className="flex gap-2 items-center">
                  <ColorSwatch value={newCategoryColor} onChange={setNewCategoryColor} />
                  <Input value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder="새 카테고리 이름" className="flex-1" maxLength={20} />
                  <button type="submit" disabled={pending.has("addCategory") || !newCategoryName.trim()} className={btn("primary", "md", "px-4")}>{pending.has("addCategory") ? "추가 중…" : "추가"}</button>
                </form>
                <div className="-mx-2 max-h-[50vh] overflow-y-auto">
                  {categories.map((c) => (
                    <div key={c.id}>
                      {editingCategoryId === c.id ? (
                        <div className="flex gap-2 items-center px-2 py-1.5">
                          <ColorSwatch value={editCategoryForm.color} onChange={(v) => setEditCategoryForm((p) => ({ ...p, color: v }))} />
                          <Input value={editCategoryForm.name} onChange={(e) => setEditCategoryForm((p) => ({ ...p, name: e.target.value }))} className="flex-1" maxLength={20}
                            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); run("editCategory", "카테고리 저장 중", () => updateCategory(c.id)); } if (e.key === "Escape") setEditingCategoryId(null); }} autoFocus />
                          <button type="button" disabled={pending.has("editCategory")} onClick={() => run("editCategory", "카테고리 저장 중", () => updateCategory(c.id))} className={btn("primary", "sm")}>{pending.has("editCategory") ? "저장 중…" : "저장"}</button>
                          <button type="button" onClick={() => setEditingCategoryId(null)} className={btn("gray", "sm")}>취소</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3 rounded-2xl pl-3 pr-1 py-1 hover:bg-parchment/70">
                          <span className="w-3.5 h-3.5 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
                          <span className="flex-1 text-[15px] font-medium text-ink">{c.name}</span>
                          <button onClick={() => { setEditingCategoryId(c.id); setEditCategoryForm({ name: c.name, color: c.color }); }}
                            className={iconBtn()} aria-label={`${c.name} 수정`}>
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button onClick={() => deleteCategory(c.id)} className={iconBtn("danger")} aria-label={`${c.name} 삭제`}>
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  {loading ? <ListSkeleton label="카테고리" /> : categories.length === 0 && <EmptyState text="아직 카테고리가 없어요." />}
                </div>
              </DialogContent>
            </Dialog>

            {/* 도서 등록 시트 */}
            <Dialog open={bookModalOpen} onOpenChange={(open) => { if (pending.has("addBook")) return; if (!open) resetBookModal(); setBookModalOpen(open); }}>
              <DialogContent className={cn(SHEET, "sm:max-w-2xl max-h-[90vh] flex flex-col")}>
                <DialogHeader className="flex-shrink-0">
                  <DialogTitle>어떤 책을 등록할까요?</DialogTitle>
                </DialogHeader>
                <form onSubmit={(e) => { e.preventDefault(); void run("addBook", "도서 등록 중", addBook); }} className="flex flex-col flex-1 min-h-0 gap-5">
                  <div className="flex-1 overflow-y-auto space-y-5 -mx-1 px-1">
                    <BookSearchField
                      value={bookSearch}
                      onChange={handleBookSearchChange}
                      onFocus={() => bookSearchResults.length > 0 && setBookSearchOpen(true)}
                      onClear={() => { handleBookSearchChange(""); setBookSearchOpen(false); }}
                      open={bookSearchOpen}
                      searching={bookSearching}
                      results={bookSearchResults}
                      onPick={selectBookFromSearch}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-3">
                      <Field label="제목">
                        <Input value={bookForm.title} onChange={(e) => setBookForm((p) => ({ ...p, title: e.target.value }))} placeholder="책 제목" />
                      </Field>
                      <Field label="저자">
                        <Input value={bookForm.author} onChange={(e) => setBookForm((p) => ({ ...p, author: e.target.value }))} placeholder="저자" />
                      </Field>
                    </div>
                    {bookForm.isbn && (
                      <p className="text-[13px] text-stone-500 -mt-2">ISBN <span className="font-mono">{bookForm.isbn}</span></p>
                    )}
                    <Field label="표지 URL" hint="선택">
                      <Input value={bookForm.cover_url} onChange={(e) => setBookForm((p) => ({ ...p, cover_url: e.target.value }))} placeholder="https://..." />
                    </Field>

                    {bookDetailFetching && <SourceLoading />}
                    {bookSources && (
                      <SourcePicker
                        sources={bookSources}
                        cover={selectedCoverSource}
                        desc={selectedDescSource}
                        onPick={(c, d, coverUrl, description) => {
                          setSelectedCoverSource(c);
                          setSelectedDescSource(d);
                          setBookForm((p) => ({ ...p, cover_url_hires: coverUrl, description }));
                        }}
                      />
                    )}

                    <Field label="소개">
                      <Textarea value={bookForm.description} onChange={(e) => setBookForm((p) => ({ ...p, description: e.target.value }))} rows={4} className="resize-none" />
                    </Field>
                    <Field label="카테고리">
                      {loading ? <ChipSkeleton label="카테고리" /> : <CategorySelect
                        categories={categories}
                        value={bookForm.category_id}
                        onChange={(v) => setBookForm((p) => ({ ...p, category_id: v }))}
                        onAddCategory={async (name, color) => {
                          const res = await fetchChecked("/api/categories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, color }) });
                          const created = await res.json();
                          await loadAll();
                          return created;
                        }}
                      />}
                    </Field>
                  </div>
                  <div className="flex-shrink-0 grid grid-cols-[1fr_2fr] gap-2">
                    <button type="button" disabled={pending.has("addBook")} onClick={() => { resetBookModal(); setBookModalOpen(false); }} className={btn("gray", "lg")}>닫기</button>
                    <button type="submit" disabled={pending.has("addBook") || bookDetailFetching || !bookForm.title || !bookForm.author || !bookForm.category_id} className={btn("primary", "lg")}>
                      {bookDetailFetching ? <><Loader2 className="w-4 h-4 animate-spin" /> 정보 가져오는 중</> : pending.has("addBook") ? "등록 중…" : "등록하기"}
                    </button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        )}

        {/* ── 멤버 ── */}
        {active === "members" && (
          <div className="space-y-4">
            <PageHeader title="멤버" description="함께 읽는 사람들을 관리해요." />
            <Card title="멤버 추가">
              <form onSubmit={(e) => { e.preventDefault(); void run("addMember", "멤버 추가 중", addMember); }} className="flex gap-2">
                <Input value={newMemberName} onChange={(e) => setNewMemberName(e.target.value)} placeholder="이름" className="flex-1" maxLength={20} aria-label="멤버 이름" />
                <button type="submit" disabled={pending.has("addMember") || !newMemberName.trim()} className={btn("primary", "md")}>{pending.has("addMember") ? "추가 중…" : "추가"}</button>
              </form>
            </Card>

            <Card title={<>멤버 <span className="text-brick tabular-nums">{loading ? <Skeleton width={18} /> : members.length}</span></>}>
              {loading ? <ListSkeleton label="멤버" /> : members.length > 0 ? (
                <div className="-mx-2 md:-mx-3">
                  {members.map((m) => (
                    <div key={m.id} className="flex items-center gap-3.5 px-2 md:px-3 py-2.5 rounded-2xl hover:bg-parchment/60">
                      <Avatar name={m.name} />
                      <span className="flex-1 text-[16px] font-semibold text-ink">{m.name}</span>
                      <button onClick={() => deleteMember(m.id)} className={iconBtn("danger")} aria-label={`${m.name} 삭제`}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : <EmptyState icon={<Users className="w-6 h-6" />} text="아직 멤버가 없어요." />}
            </Card>
          </div>
        )}

        {/* ── 도서 후보 ── */}
        {active === "candidates" && (
          <div className="space-y-4">
            <PageHeader
              title="도서 후보"
              description="멤버들이 추천한 책을 선정하거나 탈락시켜요."
              action={
                <button type="button" onClick={() => setCandidateModalOpen(true)} className={btn("primary", "md")}>
                  <Plus className="w-4 h-4" /> 후보 등록
                </button>
              }
            />

            <Segmented
              layoutId="admin-candidate-filter"
              value={candidateFilter}
              onChange={setCandidateFilter}
              className="bg-white"
              options={[
                { value: "all", label: loading ? "전체" : `전체 ${candidates.length}` },
                { value: "pending", label: "대기" },
                { value: "selected", label: "선정" },
                { value: "rejected", label: "탈락" },
              ]}
            />

            {(() => {
              if (loading) return <Card><ListSkeleton label="도서 후보" /></Card>;
              const list = candidateFilter === "all" ? candidates : candidates.filter((c) => c.status === candidateFilter);
              if (list.length === 0) {
                return <Card><EmptyState icon={<BookMarked className="w-6 h-6" />} text={candidates.length === 0 ? "아직 추천받은 책이 없어요." : "이 상태인 후보가 없어요."} /></Card>;
              }
              return (
                <Card>
                  <div className="-mx-2 md:-mx-3 -my-2">
                    {list.map((c) => (
                      <div key={c.id} className="flex flex-wrap sm:flex-nowrap items-center gap-x-3.5 gap-y-3 px-2 md:px-3 py-3.5 rounded-2xl hover:bg-parchment/50">
                        <button
                          type="button"
                          onClick={() => openCandidateEdit(c)}
                          className="flex-1 min-w-0 flex items-center gap-3.5 text-left cursor-pointer group"
                          aria-label={`${c.title} 고치기`}
                        >
                          <Cover url={c.cover_url_hires ?? c.cover_url} title={c.title} />
                          <span className="flex-1 min-w-0">
                            <span className="flex items-center gap-1.5 text-[16px] font-semibold text-ink">
                              <span className="truncate">{c.title}</span>
                              <Pencil className="w-3.5 h-3.5 text-stone-400 flex-shrink-0 md:opacity-0 md:group-hover:opacity-100 transition-opacity" />
                            </span>
                            <span className="block text-[13px] text-stone-500 truncate mt-0.5">{c.author} · {c.proposed_by} 추천</span>
                          </span>
                        </button>
                        <Segmented
                          layoutId={`admin-candidate-${c.id}`}
                          size="sm"
                          value={(["pending", "selected", "rejected"].includes(c.status) ? c.status : "pending") as "pending" | "selected" | "rejected"}
                          disabled={pending.has(`candidate-${c.id}`)}
                          onChange={(v) => run(`candidate-${c.id}`, "후보 상태 변경 중", () => updateCandidateStatus(c.id, v))}
                          className="w-full sm:w-auto"
                          options={[
                            { value: "pending", label: "대기" },
                            { value: "selected", label: <span className={c.status === "selected" ? "text-pine" : undefined}>선정</span> },
                            { value: "rejected", label: <span className={c.status === "rejected" ? "text-brick" : undefined}>탈락</span> },
                          ]}
                        />
                      </div>
                    ))}
                  </div>
                </Card>
              );
            })()}

            {/* 후보 등록 시트 */}
            <Dialog open={candidateModalOpen} onOpenChange={(open) => { if (pending.has("addCandidate")) return; if (!open) resetCandidateModal(); setCandidateModalOpen(open); }}>
              <DialogContent className={cn(SHEET, "sm:max-w-lg max-h-[90vh] flex flex-col")}>
                <DialogHeader className="flex-shrink-0">
                  <DialogTitle>{editingCandidateId !== null ? "후보 도서 고치기" : "어떤 책을 추천받았나요?"}</DialogTitle>
                </DialogHeader>
                <form onSubmit={(e) => { e.preventDefault(); void run("addCandidate", "후보 도서 저장 중", addCandidate); }} className="flex flex-col flex-1 min-h-0 gap-5">
                  <div className="flex-1 overflow-y-auto space-y-5 -mx-1 px-1">
                    <BookSearchField
                      value={candidateSearch}
                      onChange={handleCandidateSearchChange}
                      onFocus={() => candidateSearchResults.length > 0 && setCandidateSearchOpen(true)}
                      onClear={() => { handleCandidateSearchChange(""); setCandidateSearchOpen(false); setCandidateForm((p) => ({ ...p, title: "", author: "", cover_url: "" })); }}
                      open={candidateSearchOpen}
                      searching={candidateSearching}
                      results={candidateSearchResults}
                      onPick={selectCandidateFromSearch}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-3">
                      <Field label="제목">
                        <Input value={candidateForm.title} onChange={(e) => setCandidateForm((p) => ({ ...p, title: e.target.value }))} placeholder="책 제목" />
                      </Field>
                      <Field label="저자">
                        <Input value={candidateForm.author} onChange={(e) => setCandidateForm((p) => ({ ...p, author: e.target.value }))} placeholder="저자" />
                      </Field>
                    </div>
                    <Field label="추천한 사람">
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap gap-2">
                          {members.map((m) => (
                            <Chip
                              key={m.id}
                              on={candidateForm.proposed_by === m.name}
                              onClick={() => setCandidateForm((p) => ({ ...p, proposed_by: p.proposed_by === m.name ? "" : m.name }))}
                            >
                              {m.name}
                            </Chip>
                          ))}
                        </div>
                        <Input
                          value={members.some((m) => m.name === candidateForm.proposed_by) ? "" : candidateForm.proposed_by}
                          onChange={(e) => setCandidateForm((p) => ({ ...p, proposed_by: e.target.value }))}
                          placeholder="목록에 없으면 직접 입력"
                        />
                      </div>
                    </Field>
                    {candidateDetailFetching && <SourceLoading />}
                    {candidateSources && (
                      <SourcePicker
                        sources={candidateSources}
                        cover={candidateCoverSource}
                        desc={candidateDescSource}
                        onPick={(c, d, coverUrl, description) => {
                          setCandidateCoverSource(c);
                          setCandidateDescSource(d);
                          setCandidateForm((p) => ({ ...p, cover_url_hires: coverUrl, description }));
                        }}
                      />
                    )}
                    <Field label="줄거리">
                      <Textarea value={candidateForm.description} onChange={(e) => setCandidateForm((p) => ({ ...p, description: e.target.value }))} rows={3} className="resize-none" />
                    </Field>
                    <Field label="추천 이유" hint="선택">
                      <Textarea
                        value={candidateForm.notes}
                        onChange={(e) => setCandidateForm((p) => ({ ...p, notes: e.target.value }))}
                        placeholder="이 책을 추천하는 이유를 간단히 적어주세요."
                        rows={3}
                        className="resize-none"
                      />
                    </Field>
                  </div>
                  <div className="flex-shrink-0 grid grid-cols-[1fr_2fr] gap-2">
                    <button type="button" disabled={pending.has("addCandidate")} onClick={() => { resetCandidateModal(); setCandidateModalOpen(false); }} className={btn("gray", "lg")}>닫기</button>
                    <button type="submit" disabled={pending.has("addCandidate") || candidateDetailFetching || !candidateForm.title || !candidateForm.author || !candidateForm.proposed_by} className={btn("primary", "lg")}>
                      {pending.has("addCandidate") ? "저장 중…" : editingCandidateId !== null ? "저장하기" : "등록하기"}
                    </button>
                  </div>
                  {editingCandidateId !== null && (
                    <button type="button" disabled={pending.has("addCandidate")} onClick={() => deleteCandidate(editingCandidateId)} className={btn("danger", "md", "w-full -mt-2")}>
                      <Trash2 className="w-4 h-4" /> 후보에서 지우기
                    </button>
                  )}
                </form>
              </DialogContent>
            </Dialog>
          </div>
        )}

        {/* ── 독후감 ── */}
        {active === "reviews" && (() => {
          const byMeeting = new Map<string, Review[]>();
          const byBook = new Map<string, Review[]>();
          const byMember = new Map<string, Review[]>();
          for (const r of reviews) {
            const mk = r.meeting_id != null ? String(r.meeting_id) : "__none__";
            if (!byMeeting.has(mk)) byMeeting.set(mk, []);
            byMeeting.get(mk)!.push(r);
            const bk = r.books?.title ?? "도서 미지정";
            if (!byBook.has(bk)) byBook.set(bk, []);
            byBook.get(bk)!.push(r);
            if (!byMember.has(r.author_name)) byMember.set(r.author_name, []);
            byMember.get(r.author_name)!.push(r);
          }

          return (
            <div className="space-y-4">
              <PageHeader title="독후감" description={reviews.length > 0 ? `지금까지 ${reviews.length}편이 모였어요.` : "모인 독후감을 읽고 고쳐요."} />

              <Segmented
                layoutId="admin-review-tab"
                value={reviewView}
                onChange={setReviewView}
                className="bg-white"
                options={[
                  { value: "gathering", label: "모임별" },
                  { value: "book", label: "도서별" },
                  { value: "member", label: "사람별" },
                ]}
              />

              {loading ? <ListSkeleton label="독후감" /> : reviews.length === 0 ? (
                <Card><EmptyState icon={<FileText className="w-6 h-6" />} text="아직 제출된 독후감이 없어요." /></Card>
              ) : (
                <>
                  {reviewView === "gathering" && (
                    <>
                      {meetings.filter((m) => byMeeting.has(String(m.id))).map((m) => {
                        const mrs = byMeeting.get(String(m.id)) ?? [];
                        return (
                          <Card key={m.id} title={m.title} description={`${format(new Date(m.date + "T00:00:00"), "yyyy년 M월 d일", { locale: ko })} · ${mrs.length}편`}>
                            <div className="-mx-2 md:-mx-3 -mb-2 space-y-1">{mrs.map(reviewRow)}</div>
                          </Card>
                        );
                      })}
                      {byMeeting.has("__none__") && (
                        <Card title="모임 미지정" description={`${byMeeting.get("__none__")!.length}편`}>
                          <div className="-mx-2 md:-mx-3 -mb-2 space-y-1">{(byMeeting.get("__none__") ?? []).map(reviewRow)}</div>
                        </Card>
                      )}
                    </>
                  )}

                  {reviewView === "book" && Array.from(byBook.entries()).map(([bookTitle, brs]) => (
                    <Card
                      key={bookTitle}
                      title={
                        <span className="flex items-center gap-3">
                          <Cover url={brs[0]?.books?.cover_url_hires ?? brs[0]?.books?.cover_url ?? null} title={bookTitle} size="sm" />
                          <span className="min-w-0">
                            <span className="block truncate">{bookTitle}</span>
                            <span className="block text-[14px] font-normal text-stone-500 mt-0.5">{brs.length}편</span>
                          </span>
                        </span>
                      }
                    >
                      <div className="-mx-2 md:-mx-3 -mb-2 space-y-1">{brs.map(reviewRow)}</div>
                    </Card>
                  ))}

                  {reviewView === "member" && Array.from(byMember.entries()).sort((a, b) => b[1].length - a[1].length).map(([name, mrs]) => (
                    <Card
                      key={name}
                      title={
                        <span className="flex items-center gap-3">
                          <Avatar name={name} />
                          <span>
                            <span className="block">{name}</span>
                            <span className="block text-[14px] font-normal text-stone-500 mt-0.5">{mrs.length}편</span>
                          </span>
                        </span>
                      }
                    >
                      <div className="-mx-2 md:-mx-3 -mb-2 space-y-1">{mrs.map(reviewRow)}</div>
                    </Card>
                  ))}
                </>
              )}
            </div>
          );
        })()}

        {/* ── 공지 ── */}
        {active === "announcements" && (
          <div className="space-y-4">
            <PageHeader title="공지" description="멤버들에게 알릴 소식을 올려요." />
            <Card title="새 공지 쓰기">
              <form onSubmit={(e) => { e.preventDefault(); void run("addAnn", "공지 등록 중", addAnn); }} className="space-y-5">
                <Field label="제목">
                  <Input value={annForm.title} onChange={(e) => setAnnForm((p) => ({ ...p, title: e.target.value }))} placeholder="어떤 소식인가요?" />
                </Field>
                <Field label="내용">
                  <Textarea value={annForm.content} onChange={(e) => setAnnForm((p) => ({ ...p, content: e.target.value }))} rows={4} className="resize-none" />
                </Field>
                <Switch
                  checked={annForm.is_pinned}
                  onChange={(v) => setAnnForm((p) => ({ ...p, is_pinned: v }))}
                  label="맨 위에 고정"
                  description="고정한 공지는 목록 맨 위에 보여요."
                />
                <button type="submit" disabled={pending.has("addAnn") || !annForm.title.trim()} className={btn("primary", "lg", "w-full")}>{pending.has("addAnn") ? "등록 중…" : "공지 올리기"}</button>
              </form>
            </Card>

            <Card title={<>공지 <span className="text-brick tabular-nums">{loading ? <Skeleton width={18} /> : announcements.length}</span></>}>
              {loading ? <ListSkeleton label="공지" /> : announcements.length > 0 ? (
                <div className="-mx-2 md:-mx-3">
                  {announcements.map((a) => (
                    <div key={a.id} className="flex items-start gap-3 px-2 md:px-3 py-3.5 rounded-2xl hover:bg-parchment/60">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          {a.is_pinned && <Badge tone="brick">고정</Badge>}
                          <span className="text-[16px] font-semibold text-ink truncate">{a.title}</span>
                        </div>
                        <p className="text-[14px] text-stone-600 line-clamp-2 mt-1 leading-relaxed">{a.content}</p>
                      </div>
                      <button onClick={() => deleteAnn(a.id)} className={iconBtn("danger", "-mr-1")} aria-label={`${a.title} 삭제`}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : <EmptyState icon={<Megaphone className="w-6 h-6" />} text="아직 올린 공지가 없어요." />}
            </Card>
          </div>
        )}

        {/* ── 토론 질문 AI ── */}
        {active === "discussion" && (
          <div className="space-y-4">
            <PageHeader title="토론 질문 AI" description="모임과 독후감을 고르면 AI가 토론 질문을 만들어줘요." />
            {loading ? <ListSkeleton label="토론 자료" /> : <AdminDiscussionGenerator meetings={meetings as any} discussions={discussions as any} />}
          </div>
        )}

        {/* ── PDF ── */}
        {active === "pdf" && (loading ? <ListSkeleton label="PDF 모임 목록" /> : <PdfSection meetings={meetings} />)}
        </div>
      </main>

      {/* ── 새 모임 등록 - 책 선택 ── */}
      <BookPickerModal
        open={newMeetingBookModalOpen}
        books={books}
        selectedBookIds={meetingForm.book_ids}
        onSelect={(id) => { setMeetingForm((p) => ({ ...p, book_ids: p.book_ids.includes(id) ? p.book_ids.filter((x) => x !== id) : [...p.book_ids, id] })); }}
        onClose={() => setNewMeetingBookModalOpen(false)}
      />

      {/* ── 모바일 하단 탭 바 + 전체 메뉴 ── */}
      <MobileTabBar active={active} onSelect={handleSetActive} onMore={() => setMoreOpen(true)} transition={navTransition} />
      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className={cn(SHEET, "sm:max-w-sm flex flex-col")}>
          <DialogHeader>
            <DialogTitle>전체</DialogTitle>
          </DialogHeader>
          <nav className="-mx-2 min-h-0 overflow-y-auto" aria-label="전체 메뉴">
            {MENU.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => { handleSetActive(id); setMoreOpen(false); }}
                aria-current={active === id ? "page" : undefined}
                className={cn(
                  "w-full flex items-center gap-3.5 px-2 py-1.5 rounded-2xl text-left tap cursor-pointer hover:bg-parchment/70",
                  active === id ? "text-brick" : "text-ink"
                )}
              >
                <span className={cn("w-10 h-10 rounded-xl flex items-center justify-center", active === id ? "bg-brick/10" : "bg-parchment text-stone-600")}>
                  <Icon className="w-5 h-5" />
                </span>
                <span className="flex-1 text-[16px] font-semibold">{label}</span>
                <ChevronRight className="w-5 h-5 text-stone-400" />
              </button>
            ))}
          </nav>
          <button type="button" disabled={loggingOut} onClick={() => run("logout", "로그아웃 중", logout)} className={btn("gray", "md", "w-full flex-shrink-0")}>
            <LogOut className="w-4 h-4" /> {loggingOut ? "로그아웃 중…" : "로그아웃"}
          </button>
        </DialogContent>
      </Dialog>
    </div>
    </SkeletonTheme>
  );
}

// 펼침 패널 공통 전환. 높이는 transform 으로 대체할 수 없는 아코디언에서만 쓴다.
function useAccordionTransition() {
  const reduceMotion = useReducedMotion();
  return reduceMotion
    ? { duration: 0 }
    : ({ duration: 0.22, ease: [0.23, 1, 0.32, 1] } as const);
}

// ── 모바일 하단 탭 바 ──
// 메뉴 아홉 개를 다 늘어놓지 않는다. 자주 쓰는 넷만 두고 나머지는 '전체'에 담는다.
const TAB_IDS = ["dashboard", "meetings", "books", "reviews"] as const satisfies readonly SectionId[];

function MobileTabBar({
  active, onSelect, onMore, transition,
}: {
  active: SectionId;
  onSelect: (id: SectionId) => void;
  onMore: () => void;
  transition: object;
}) {
  const inMore = !(TAB_IDS as readonly SectionId[]).includes(active);
  const tabs = [
    ...TAB_IDS.map((id) => {
      const m = MENU.find((x) => x.id === id)!;
      return { key: id as string, label: m.label, Icon: m.icon, on: active === id, onClick: () => onSelect(id) };
    }),
    { key: "more", label: "전체", Icon: LayoutGrid, on: inMore, onClick: onMore },
  ];
  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/90 supports-[backdrop-filter]:bg-white/80 backdrop-blur-xl border-t border-sand/70 pb-safe"
      aria-label="관리자 메뉴"
    >
      <div className="flex">
        {tabs.map(({ key, label, Icon, on, onClick }) => (
          <button
            key={key}
            onClick={onClick}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative flex-1 flex flex-col items-center justify-center gap-1 pt-2.5 pb-2 min-h-[58px] text-[11px] font-semibold tap cursor-pointer",
              on ? "text-ink" : "text-stone-400"
            )}
          >
            {on && (
              <motion.span
                layoutId="admin-tabbar-active"
                className="absolute top-0 h-[3px] w-6 rounded-full bg-brick"
                transition={transition}
              />
            )}
            <Icon className="w-[22px] h-[22px]" strokeWidth={on ? 2.4 : 2} />
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

// ── 작은 조각들 ──

function Cover({ url, title, size = "md" }: { url: string | null | undefined; title: string; size?: "sm" | "md" }) {
  return (
    <div className={cn(
      "flex-shrink-0 rounded-lg overflow-hidden bg-parchment shadow-[0_1px_4px_rgba(28,26,23,0.12)]",
      size === "md" ? "w-11 h-16" : "w-9 h-[52px]"
    )}>
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt={title} className="w-full h-full object-cover" />
        : <div className="w-full h-full flex items-center justify-center"><BookCopy className="w-4 h-4 text-stone-400" /></div>}
    </div>
  );
}

function CoverStack({ books }: { books: BookBasic[] }) {
  if (books.length === 0) {
    return (
      <div className="w-11 h-16 rounded-lg bg-white flex items-center justify-center flex-shrink-0">
        <BookCopy className="w-4 h-4 text-stone-400" />
      </div>
    );
  }
  return (
    <div className="flex flex-shrink-0">
      {books.slice(0, 3).map((b, i) => (
        <div key={b.id} className={cn(i > 0 && "-ml-5")} style={{ zIndex: 3 - i }}>
          <Cover url={b.cover_url_hires ?? b.cover_url} title={b.title} />
        </div>
      ))}
    </div>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="w-10 h-10 rounded-full bg-brick/10 text-brick flex items-center justify-center text-[15px] font-bold flex-shrink-0">
      {name[0]}
    </span>
  );
}

function DateTile({ date, highlight }: { date: string; highlight?: boolean }) {
  const d = new Date(date + "T00:00:00");
  return (
    <div className={cn(
      "w-12 h-12 rounded-2xl flex flex-col items-center justify-center flex-shrink-0",
      highlight ? "bg-brick/10 text-brick" : "bg-parchment text-stone-600"
    )}>
      <span className="text-[10px] font-semibold leading-none opacity-80">{format(d, "M월")}</span>
      <span className="text-[17px] font-bold leading-none mt-1">{format(d, "d")}</span>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[14px] font-semibold tap cursor-pointer",
        on ? "bg-brick/10 text-brick ring-1 ring-inset ring-brick/40" : "bg-parchment text-stone-700 hover:bg-sand/60"
      )}
    >
      {on && <Check className="w-4 h-4" />}
      {children}
    </button>
  );
}

function ColorSwatch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="relative w-12 h-12 rounded-[14px] bg-parchment flex items-center justify-center flex-shrink-0 cursor-pointer tap" title="색상 선택">
      <span className="w-5 h-5 rounded-full" style={{ backgroundColor: value }} />
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" aria-label="색상 선택" />
    </label>
  );
}

/** 고른 책 목록 + 더 고르기 버튼. 새 모임 폼과 모임 상세에서 같이 쓴다. */
function BookChips({ books, onRemove, onOpen }: { books: { id: number; title: string }[]; onRemove: (id: number) => void; onOpen: () => void }) {
  return (
    <div className="space-y-2">
      {books.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {books.map((b) => (
            <span key={b.id} className="inline-flex items-center gap-1 h-9 pl-3.5 pr-1.5 rounded-full bg-brick/10 text-brick text-[14px] font-semibold max-w-full">
              <span className="truncate">{b.title}</span>
              <button type="button" onClick={() => onRemove(b.id)} className="w-6 h-6 rounded-full inline-flex items-center justify-center hover:bg-brick/15 cursor-pointer tap" aria-label={`${b.title} 빼기`}>
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
      <button type="button" onClick={onOpen} className="toss-field w-full flex items-center justify-between text-left cursor-pointer tap">
        <span className="text-stone-500">{books.length > 0 ? "책 더 고르기" : "책을 골라주세요"}</span>
        <ChevronRight className="w-5 h-5 text-stone-400" />
      </button>
    </div>
  );
}

function BookSearchField({
  value, onChange, onFocus, onClear, open, searching, results, onPick,
}: {
  value: string;
  onChange: (q: string) => void;
  onFocus: () => void;
  onClear: () => void;
  open: boolean;
  searching: boolean;
  results: SearchHit[];
  onPick: (hit: SearchHit) => void;
}) {
  return (
    <Field label="책 찾기">
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-500 pointer-events-none" />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          placeholder="제목이나 저자로 검색"
          className="!pl-12 !pr-11"
        />
        {value && (
          <button type="button" onClick={onClear} className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-stone-400/40 text-white inline-flex items-center justify-center cursor-pointer tap" aria-label="검색어 지우기">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        {open && (searching || results.length > 0) && (
          <div className="absolute z-50 w-full mt-2 bg-white rounded-2xl shadow-[0_12px_40px_-8px_rgba(28,26,23,0.25)] overflow-hidden">
            {searching ? (
              <SearchSkeleton />
            ) : (
              <ul className="max-h-72 overflow-y-auto p-1.5">
                {results.map((b, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => onPick(b)} className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-parchment text-left tap cursor-pointer">
                      <Cover url={b.thumbnail} title={b.title} size="sm" />
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-ink truncate">{b.title}</p>
                        <p className="text-[13px] text-stone-500 truncate">{b.authors.join(", ")}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Field>
  );
}

function SourceLoading() {
  return (
    <LoadingRegion label="도서 표지와 소개" className="space-y-3 rounded-2xl bg-parchment p-4">
      <div className="flex gap-3">
        {[0, 1, 2].map(i => <Bone key={i} className="h-20 w-14" />)}
      </div>
      <TextBones />
    </LoadingRegion>
  );
}

const COVER_SOURCES: { key: CoverKey; label: string }[] = [
  { key: "kyobo", label: "교보" },
  { key: "naver", label: "네이버" },
  { key: "google", label: "Google" },
  { key: "kakao", label: "카카오" },
];
const DESC_SOURCES: { key: SourceKey; label: string }[] = [
  { key: "naver", label: "네이버" },
  { key: "google", label: "Google" },
  { key: "kakao", label: "카카오" },
];

/** 여러 출처에서 가져온 표지·소개 중 하나씩 고른다. */
function SourcePicker({
  sources, cover, desc, onPick,
}: {
  sources: BookSources;
  cover: CoverKey;
  desc: SourceKey;
  onPick: (cover: CoverKey, desc: SourceKey, coverUrl: string, description: string) => void;
}) {
  const getImg = (k: CoverKey) =>
    k === "kakao" ? sources.kakao.thumbnail : k === "kyobo" ? sources.kyobo?.hiresUrl ?? null : sources[k]?.hiresUrl ?? null;
  const getDesc = (k: SourceKey) => (k === "kakao" ? sources.kakao.description : sources[k]?.description ?? null);
  const pick = (c: CoverKey, d: SourceKey) => onPick(c, d, c === "kakao" ? "" : getImg(c) ?? "", getDesc(d) ?? "");

  return (
    <div className="rounded-2xl bg-parchment p-4 space-y-4">
      <div>
        <p className="text-[13px] font-semibold text-stone-600 mb-2.5">표지</p>
        <div className="flex gap-2.5">
          {COVER_SOURCES.map(({ key, label }) => {
            const url = getImg(key);
            const selected = cover === key;
            const keyMissing = key === "naver" && sources.naverKeyMissing;
            return (
              <button
                key={key}
                type="button"
                disabled={keyMissing}
                onClick={() => pick(key, desc)}
                aria-pressed={selected}
                className={cn(
                  "flex flex-col items-center gap-1.5 p-1.5 rounded-xl tap",
                  keyMissing ? "opacity-40 cursor-not-allowed" : "cursor-pointer",
                  selected ? "bg-white ring-2 ring-brick" : "hover:bg-white/70"
                )}
              >
                {url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={url} alt={label} className="w-12 h-[68px] object-cover rounded-md shadow-sm" />
                ) : (
                  <div className="w-12 h-[68px] rounded-md bg-sand flex items-center justify-center text-[11px] text-stone-500 text-center leading-tight px-1">
                    {keyMissing ? "키 없음" : "없음"}
                  </div>
                )}
                <span className={cn("text-[12px] font-semibold", selected ? "text-brick" : "text-stone-500")}>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <p className="text-[13px] font-semibold text-stone-600 mb-2.5">소개</p>
        <div className="flex flex-col gap-1.5">
          {DESC_SOURCES.map(({ key, label }) => {
            const text = getDesc(key);
            const selected = desc === key;
            const keyMissing = key === "naver" && sources.naverKeyMissing;
            return (
              <button
                key={key}
                type="button"
                disabled={keyMissing}
                onClick={() => pick(cover, key)}
                aria-pressed={selected}
                className={cn(
                  "flex items-baseline gap-2.5 text-left px-3.5 py-2.5 rounded-xl bg-white text-[13px] tap",
                  keyMissing ? "opacity-40 cursor-not-allowed" : "cursor-pointer",
                  selected ? "ring-2 ring-brick" : "hover:ring-1 hover:ring-sand"
                )}
              >
                <span className={cn("font-semibold flex-shrink-0", selected ? "text-brick" : "text-stone-600")}>{label}</span>
                {keyMissing
                  ? <span className="text-stone-500">API 키 없음 (NAVER_CLIENT_ID/SECRET)</span>
                  : text
                    ? <span className="text-stone-700 line-clamp-1">{text}</span>
                    : key === "naver" && sources.naverError
                      ? <span className="text-brick line-clamp-1" title={sources.naverError}>오류: {sources.naverError}</span>
                      : <span className="text-stone-400">없음</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Book picker modal ──
function BookPickerModal({
  open, books, selectedBookIds, onSelect, onClose, saveState,
}: {
  open: boolean;
  books: Book[];
  selectedBookIds: number[];
  saveState?: SaveState;
  onSelect: (id: number) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");

  const filtered = books.filter((b) => {
    const q = query.toLowerCase();
    return !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q);
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn(SHEET, "sm:max-w-xl max-h-[85vh] flex flex-col")}>
        <DialogHeader>
          <DialogTitle>어떤 책을 읽나요?</DialogTitle>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-500 pointer-events-none" />
          <Input className="!pl-12" placeholder="제목이나 저자로 검색" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        </div>
        <div className="flex-1 overflow-y-auto min-h-0 -mx-2">
          {filtered.length === 0 ? (
            <EmptyState text="검색 결과가 없어요." />
          ) : (
            filtered.map((b) => {
              const isSelected = selectedBookIds.includes(b.id);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelect(b.id)}
                  aria-pressed={isSelected}
                  className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-2xl text-left tap cursor-pointer hover:bg-parchment/70"
                >
                  <Cover url={b.cover_url_hires ?? b.cover_url} title={b.title} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-semibold text-ink leading-snug line-clamp-2">{b.title}</p>
                    <p className="text-[13px] text-stone-500 mt-0.5 truncate">{b.author}</p>
                  </div>
                  <span className={cn(
                    "w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-colors",
                    isSelected ? "bg-brick text-white" : "bg-parchment text-transparent"
                  )}>
                    <Check className="w-3.5 h-3.5" strokeWidth={3} />
                  </span>
                </button>
              );
            })
          )}
        </div>
        {saveState && <SavedIndicator saved={saveState} />}
        <button type="button" onClick={onClose} className={btn("primary", "lg", "w-full")}>
          {selectedBookIds.length > 0 ? `${selectedBookIds.length}권 골랐어요` : "닫기"}
        </button>
      </DialogContent>
    </Dialog>
  );
}

function SavedIndicator({ saved }: { saved: SaveState }) {
  return (
    <span role="status" className={cn("text-xs font-semibold", saved === "error" ? "text-brick" : "text-pine")}>
      {{ idle: "", saving: "저장 중…", saved: "저장됨", error: "저장 실패" }[saved]}
    </span>
  );
}

/** 펼친 행 안쪽 패널. 옅은 면 위라 입력칸은 흰색으로 뒤집힌다(.toss-inset). */
function ExpandPanel({ open, children }: { open: boolean; children: React.ReactNode }) {
  const rowMotion = useAccordionTransition();
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="panel"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={rowMotion}
          className="overflow-hidden"
        >
          <div className="toss-inset mx-2 md:mx-3 mb-3 mt-1 p-4 md:p-5 rounded-2xl bg-parchment space-y-5">
            {children}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ── Meeting row ──
function MeetingAdminRow({
  meeting, members, books, upcoming, onDelete, onSaveInfo, onSaveSummary, onSaveAttendees, onSaveBooks,
}: {
  meeting: Meeting; members: Member[]; books: Book[]; upcoming: boolean;
  onDelete: () => void;
  onSaveInfo: (fields: { title?: string; date?: string }) => Promise<void>;
  onSaveSummary: (s: string) => Promise<void>;
  onSaveAttendees: (ids: number[]) => Promise<void>;
  onSaveBooks: (bookIds: number[]) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [draftInfo, setDraftInfo] = useState<{ title: string; date: string } | null>(null);
  const [summary, setSummary] = useState(meeting.summary ?? "");
  const [draftAttendees, setCurrentAttendees] = useState<number[] | null>(null);
  const [draftBookIds, setCurrentBookIds] = useState<number[] | null>(null);
  const [bookModalOpen, setBookModalOpen] = useState(false);

  const [debouncedSaveInfo, infoSaved] = useAutoSave(
    (title: string, date: string) => onSaveInfo({ title, date }), 800
  );
  const [debouncedSaveSummary, summarySaved] = useAutoSave(onSaveSummary, 1000);
  const [debouncedSaveAttendees, attendeesSaved] = useAutoSave(onSaveAttendees, 800);
  const [saveBooks, bookSaved] = useAutoSave(onSaveBooks, 0);

  const { title: currentTitle, date: currentDate } = draftInfo ?? meeting;
  const currentAttendees = draftAttendees ?? (meeting.attendees ?? []).flatMap((a) => a.member_id === null ? [] : [a.member_id]);
  const currentBookIds = draftBookIds ?? meeting.books.map((b) => b.id);

  function changeInfo(title: string, date: string) {
    setDraftInfo({ title, date });
    debouncedSaveInfo(title, date);
  }

  function handleAttendeesChange(ids: number[]) {
    setCurrentAttendees(ids);
    debouncedSaveAttendees(ids);
  }

  function handleBookToggle(bookId: number) {
    const next = currentBookIds.includes(bookId)
      ? currentBookIds.filter((id) => id !== bookId)
      : [...currentBookIds, bookId];
    setCurrentBookIds(next);
    saveBooks(next);
  }

  const currentBooks = books.filter((b) => currentBookIds.includes(b.id));

  return (
    <div>
      <button
        type="button"
        className="w-full flex items-center gap-3.5 px-2 md:px-3 py-3 rounded-2xl hover:bg-parchment/60 text-left cursor-pointer tap"
        onClick={() => setExpanded((p) => !p)}
        aria-expanded={expanded}
      >
        <DateTile date={currentDate} highlight={upcoming} />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-semibold text-ink truncate">{currentTitle}</p>
          <p className="text-[13px] text-stone-500 truncate mt-0.5">
            {format(new Date(currentDate + "T00:00:00"), "EEE요일", { locale: ko })}
            {" · "}
            {currentBooks.length > 0 ? currentBooks.map((b) => b.title).join(", ") : "책 미정"}
          </p>
        </div>
        <ChevronDown className={cn("w-5 h-5 text-stone-400 flex-shrink-0 transition-transform duration-200", expanded && "rotate-180")} />
      </button>

      <ExpandPanel open={expanded}>
        <Field label="모임 정보" hint={<SavedIndicator saved={infoSaved} />}>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px] gap-2">
            <Input
              value={currentTitle}
              onChange={(e) => changeInfo(e.target.value, currentDate)}
              placeholder="모임 이름"
              aria-label="모임 이름"
            />
            <DatePicker value={currentDate} onChange={(v) => changeInfo(currentTitle, v)} />
          </div>
        </Field>

        <Field label="읽는 책" hint={<SavedIndicator saved={bookSaved} />}>
          <BookChips books={currentBooks} onRemove={handleBookToggle} onOpen={() => setBookModalOpen(true)} />
        </Field>

        <Field label="참석자" hint={<SavedIndicator saved={attendeesSaved} />}>
          <MemberMultiSelect members={members} selected={currentAttendees} onChange={handleAttendeesChange} inset />
        </Field>

        <Field label="모임 요약" hint={<SavedIndicator saved={summarySaved} />}>
          <Textarea
            value={summary}
            onChange={(e) => { setSummary(e.target.value); debouncedSaveSummary(e.target.value); }}
            placeholder="오늘 모임은 어땠나요?"
            rows={3}
            className="resize-none"
          />
        </Field>

        <div className="flex justify-end pt-1">
          <button type="button" onClick={onDelete} className={btn("danger", "sm", "bg-white")}>
            <Trash2 className="w-3.5 h-3.5" /> 모임 삭제
          </button>
        </div>
      </ExpandPanel>

      <BookPickerModal
        open={bookModalOpen}
        books={books}
        saveState={bookSaved}
        selectedBookIds={currentBookIds}
        onSelect={handleBookToggle}
        onClose={() => setBookModalOpen(false)}
      />
    </div>
  );
}

// ── Book row ──
function BookAdminRow({
  book, categories, onDelete, onSave,
}: {
  book: Book; categories: Category[];
  onDelete: () => void;
  onSave: (updates: Partial<Book & { description: string }>) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [form, setForm] = useState({
    title: book.title, author: book.author,
    cover_url: book.cover_url ?? "", description: book.description ?? "",
    category_id: String(book.category_id ?? ""),
  });


  const cat = categories.find((c) => c.id === book.category_id);

  const [debouncedSave, saved] = useAutoSave(async (updates: typeof form) => {
    await onSave({
      title: updates.title,
      author: updates.author,
      cover_url: updates.cover_url || null,
      description: updates.description || undefined,
      category_id: updates.category_id ? Number(updates.category_id) : null,
    });
  }, 1000);

  function updateForm(patch: Partial<typeof form>) {
    const next = { ...form, ...patch };
    setForm(next);
    debouncedSave(next);
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((p) => !p)}
        aria-expanded={expanded}
        className="w-full flex items-center gap-3.5 px-2 md:px-3 py-2.5 rounded-2xl hover:bg-parchment/60 text-left cursor-pointer tap"
      >
        <Cover url={book.cover_url_hires ?? book.cover_url} title={book.title} />
        <div className="flex-1 min-w-0">
          <p className="text-[16px] font-semibold text-ink truncate">{book.title}</p>
          <p className="flex items-center gap-2 mt-1 min-w-0">
            <span className="text-[13px] text-stone-500 truncate">{book.author}</span>
            {cat && (
              <span className="text-[12px] font-semibold px-2 h-5 inline-flex items-center rounded-md flex-shrink-0" style={{ backgroundColor: cat.color + "1f", color: cat.color }}>
                {cat.name}
              </span>
            )}
          </p>
        </div>
        <ChevronDown className={cn("w-5 h-5 text-stone-400 flex-shrink-0 transition-transform duration-200", expanded && "rotate-180")} />
      </button>

      <ExpandPanel open={expanded}>
        <div className="flex justify-end h-4 -mb-3"><SavedIndicator saved={saved} /></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-3">
          <Field label="제목"><Input value={form.title} onChange={(e) => updateForm({ title: e.target.value })} /></Field>
          <Field label="저자"><Input value={form.author} onChange={(e) => updateForm({ author: e.target.value })} /></Field>
        </div>
        <Field label="표지 URL">
          <Input value={form.cover_url} onChange={(e) => updateForm({ cover_url: e.target.value })} placeholder="https://..." />
        </Field>
        <Field label="소개">
          <Textarea value={form.description} onChange={(e) => updateForm({ description: e.target.value })} rows={3} className="resize-none" />
        </Field>
        <Field label="카테고리">
          <CategorySelect categories={categories} value={form.category_id} onChange={(v) => updateForm({ category_id: v })} />
        </Field>
        <div className="flex justify-end pt-1">
          <button type="button" onClick={onDelete} className={btn("danger", "sm", "bg-white")}>
            <Trash2 className="w-3.5 h-3.5" /> 도서 삭제
          </button>
        </div>
      </ExpandPanel>
    </div>
  );
}

// ── 참석자 순서 아이템 (Reorder 전용) ──
function AttendeeOrderItem({
  name, pos, on, isFirst, isLast, onToggle, onMoveUp, onMoveDown,
}: {
  name: string; pos: number | null; on: boolean;
  isFirst: boolean; isLast: boolean;
  onToggle: () => void; onMoveUp: () => void; onMoveDown: () => void;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={name}
      dragListener={false}
      dragControls={controls}
      layout
      layoutId={name}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: on ? 1 : 0.45, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      whileDrag={{ scale: 1.02, boxShadow: "0 10px 28px rgba(28,26,23,0.14)", zIndex: 50 }}
      transition={{ layout: { type: "spring", stiffness: 400, damping: 30 }, opacity: { duration: 0.15 } }}
      className="flex items-center gap-2 pl-2 pr-3 h-14 rounded-2xl bg-parchment select-none"
      style={{ position: "relative" }}
      as="div"
    >
      <span
        onPointerDown={(e) => controls.start(e)}
        className="touch-none cursor-grab active:cursor-grabbing text-stone-400 hover:text-stone-600 flex-shrink-0 w-8 h-10 flex items-center justify-center"
        aria-hidden
      >
        <GripVertical className="w-4 h-4" />
      </span>
      <span className={cn(
        "w-7 h-7 rounded-full flex items-center justify-center text-[13px] font-bold flex-shrink-0 tabular-nums",
        pos ? "bg-brick text-white" : "bg-white text-stone-400"
      )}>
        {pos ?? "–"}
      </span>
      <span className="flex-1 text-[15px] font-semibold text-ink ml-1">{name}</span>
      <div className="flex flex-shrink-0">
        <button type="button" onClick={onMoveUp} disabled={isFirst} className={iconBtn("default", "w-9 h-9 disabled:opacity-25 disabled:cursor-default")} aria-label={`${name} 위로`}>
          <ChevronUp className="w-4 h-4" />
        </button>
        <button type="button" onClick={onMoveDown} disabled={isLast} className={iconBtn("default", "w-9 h-9 disabled:opacity-25 disabled:cursor-default")} aria-label={`${name} 아래로`}>
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={on}
        aria-label={`${name} ${on ? "빼기" : "넣기"}`}
        className={cn(
          "w-6 h-6 rounded-full flex-shrink-0 tap cursor-pointer flex items-center justify-center ml-1",
          on ? "bg-brick text-white" : "bg-white ring-1 ring-inset ring-stone-400"
        )}
      >
        {on && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
      </button>
    </Reorder.Item>
  );
}

// ── PDF 만들기 ──
function PdfSection({ meetings }: { meetings: Meeting[] }) {
  const [selectedMeetingId, setSelectedMeetingId] = useState("");
  const [order, setOrder] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loadingAttendees, setLoadingAttendees] = useState(false);
  const [includeQuestions, setIncludeQuestions] = useState(true);
  const [randomize, setRandomize] = useState(false);

  useEffect(() => {
    if (!selectedMeetingId) { setOrder([]); setSelected(new Set()); return; }
    setLoadingAttendees(true);
    const controller = new AbortController();
    fetchChecked(`/api/meetings/${selectedMeetingId}`, { signal: controller.signal })
      .then((r) => r.json())
      .then(({ reviews }) => {
        if (controller.signal.aborted) return;
        const names = new Set<string>(
          (reviews ?? []).map((r: { author_name: string }) => r.author_name)
        );
        const sorted = [...names].sort();
        setOrder(sorted);
        setSelected(new Set(sorted));
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setOrder([]); setSelected(new Set());
        toast.error("모임 자료를 불러오지 못했습니다.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoadingAttendees(false); });
    return () => controller.abort();
  }, [selectedMeetingId]);

  function toggleAll() {
    if (selected.size === order.length) setSelected(new Set());
    else setSelected(new Set(order));
  }

  function moveUp(idx: number) {
    if (idx === 0) return;
    const next = [...order];
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    setOrder(next);
  }

  function moveDown(idx: number) {
    if (idx === order.length - 1) return;
    const next = [...order];
    [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
    setOrder(next);
  }

  const orderedSelected = order.filter((name) => selected.has(name));
  const sortedMeetings = [...meetings].sort((a, b) => b.date.localeCompare(a.date));

  // 선택된 참석자 중 순서 번호 (선택된 것만 1부터)
  function selectedPos(name: string) {
    const idx = orderedSelected.indexOf(name);
    return idx === -1 ? null : idx + 1;
  }

  return (
    <div className="space-y-4">
      <PageHeader title="PDF 만들기" description="모임을 고르고 순서를 정하면 독후감을 한 권으로 묶어줘요." />

      <Card title="어떤 모임을 묶을까요?">
        {sortedMeetings.length === 0 ? (
          <EmptyState icon={<CalendarDays className="w-6 h-6" />} text="아직 만든 모임이 없어요." />
        ) : (
          <div className="-mx-2 md:-mx-3 max-h-[420px] overflow-y-auto">
            {sortedMeetings.map((m) => {
              const isSelected = String(m.id) === selectedMeetingId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMeetingId(String(m.id))}
                  aria-pressed={isSelected}
                  className={cn(
                    "w-full flex items-center gap-3.5 px-2 md:px-3 py-2.5 rounded-2xl text-left tap cursor-pointer",
                    isSelected ? "bg-brick/8" : "hover:bg-parchment/60"
                  )}
                >
                  <Cover url={m.books[0]?.cover_url_hires ?? m.books[0]?.cover_url} title={m.books[0]?.title ?? m.title} />
                  <div className="flex-1 min-w-0">
                    <p className={cn("text-[16px] font-semibold truncate", isSelected ? "text-brick" : "text-ink")}>{m.title}</p>
                    <p className="text-[13px] text-stone-500 truncate mt-0.5">
                      {format(new Date(m.date + "T00:00:00"), "yyyy년 M월 d일", { locale: ko })}
                      {m.books.length > 0 && ` · ${m.books.map((b) => b.title).join(", ")}`}
                    </p>
                  </div>
                  <span className={cn(
                    "w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0",
                    isSelected ? "bg-brick text-white" : "ring-1 ring-inset ring-stone-400"
                  )}>
                    {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {selectedMeetingId && (
        <Card
          title="누구 글부터 실을까요?"
          description={order.length > 0 ? `${selected.size}/${order.length}명 · 끌어서 순서를 바꿀 수 있어요` : undefined}
          action={order.length > 0 && (
            <button type="button" onClick={toggleAll} className={btn("gray", "sm")}>
              {selected.size === order.length ? "전체 해제" : "전체 선택"}
            </button>
          )}
        >
          {loadingAttendees ? (
            <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} height={56} borderRadius={16} />)}</div>
          ) : order.length === 0 ? (
            <EmptyState text="이 모임에는 아직 독후감이 없어요." />
          ) : (
            <Reorder.Group axis="y" values={order} onReorder={setOrder} className="space-y-2" as="div">
              {order.map((name, idx) => {
                const on = selected.has(name);
                return (
                  <AttendeeOrderItem
                    key={name}
                    name={name}
                    pos={selectedPos(name)}
                    on={on}
                    isFirst={idx === 0}
                    isLast={idx === order.length - 1}
                    onToggle={() => {
                      const next = new Set(selected);
                      if (on) next.delete(name); else next.add(name);
                      setSelected(next);
                    }}
                    onMoveUp={() => moveUp(idx)}
                    onMoveDown={() => moveDown(idx)}
                  />
                );
              })}
            </Reorder.Group>
          )}
        </Card>
      )}

      {selectedMeetingId && orderedSelected.length > 0 && (
        <Card>
          <div className="divide-y divide-parchment -my-2">
            <Switch checked={includeQuestions} onChange={setIncludeQuestions} label="AI 토론 질문 넣기" description="이 모임에 만든 토론 질문을 마지막 장에 붙여요." />
            <Switch
              checked={randomize}
              onChange={setRandomize}
              label={<span className="inline-flex items-center gap-1.5"><Shuffle className="w-4 h-4 text-stone-500" />순서 섞기</span>}
              description="위에서 정한 순서 대신 무작위로 실어요."
            />
          </div>
          <div className="mt-5">
            <PdfDownloadButton
              meetingId={selectedMeetingId}
              selectedMembers={orderedSelected}
              includeQuestions={includeQuestions}
              randomize={randomize}
              disabled={loadingAttendees}
            />
          </div>
        </Card>
      )}
    </div>
  );
}
