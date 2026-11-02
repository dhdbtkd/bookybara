import { isAdminAuthenticated } from "@/lib/auth";
import { registerCandidateBook } from "@/lib/candidate-book";
import { createClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "권한 없음" }, { status: 401 });
  const { id } = await params;
  const body = await req.json();
  const supabase = await createClient();
  if (body.status === "selected") {
    const { data: candidate, error } = await supabase.from("book_candidates").select("*").eq("id", id).single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const { error: bookError } = await registerCandidateBook(supabase, { ...candidate, ...body });
    if (bookError) return NextResponse.json({ error: bookError.message }, { status: 500 });
  }
  const { data, error } = await supabase.from("book_candidates").update(body).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "권한 없음" }, { status: 401 });
  const { id } = await params;
  const supabase = await createClient();
  const { error } = await supabase.from("book_candidates").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
