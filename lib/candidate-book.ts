import type { SupabaseClient } from "@supabase/supabase-js";

type CandidateBook = {
  title: string;
  author: string;
  cover_url: string | null;
  cover_url_hires: string | null;
  description: string | null;
};

export async function registerCandidateBook(supabase: SupabaseClient, candidate: CandidateBook) {
  const { title, author, cover_url, cover_url_hires, description } = candidate;
  if (typeof title !== "string" || !title.trim() || typeof author !== "string" || !author.trim()) {
    return { error: { message: "제목과 저자는 필수입니다." } };
  }

  // shortcut: 제목·저자로 중복을 확인하며, 동시 선정이 늘면 DB 고유 제약으로 전환한다.
  const { data, error } = await supabase.from("books")
    .select("id").eq("title", title.trim()).eq("author", author.trim()).limit(1).maybeSingle();
  if (error || data) return { error };

  return supabase.from("books").insert({
    title: title.trim(), author: author.trim(),
    cover_url: cover_url || null, cover_url_hires: cover_url_hires || null,
    description: description || null,
  });
}
