import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { registerCandidateBook } from "./candidate-book";

const candidate = {
  title: " 책 제목 ", author: " 저자 ",
  cover_url: "cover.jpg", cover_url_hires: "cover-large.jpg", description: "소개",
};

function database(existing: { id: number } | null = null, lookupError: { message: string } | null = null, insertError: { message: string } | null = null) {
  const inserted: unknown[] = [];
  const filters: unknown[] = [];
  const query = {
    select: () => query,
    eq: (column: string, value: unknown) => { filters.push([column, value]); return query; },
    limit: () => query,
    maybeSingle: async () => ({ data: existing, error: lookupError }),
    insert: async (book: unknown) => { inserted.push(book); return { error: insertError }; },
  };
  const supabase = { from: (table: string) => { assert.equal(table, "books"); return query; } } as unknown as SupabaseClient;
  return { supabase, inserted, filters };
}

test("선정 후보의 표지와 소개를 보존해 모임용 도서로 등록한다", async () => {
  const db = database();
  assert.equal((await registerCandidateBook(db.supabase, candidate)).error, null);
  assert.deepEqual(db.filters, [["title", "책 제목"], ["author", "저자"]]);
  assert.deepEqual(db.inserted, [{ ...candidate, title: "책 제목", author: "저자" }]);
});

test("이미 등록된 책은 다시 선정해도 중복 등록하지 않는다", async () => {
  const db = database({ id: 1 });
  assert.equal((await registerCandidateBook(db.supabase, candidate)).error, null);
  assert.deepEqual(db.inserted, []);
});

test("조회나 등록 실패를 호출자에게 전달한다", async () => {
  const error = { message: "DB 오류" };
  const lookup = database(null, error);
  assert.equal((await registerCandidateBook(lookup.supabase, candidate)).error, error);
  assert.deepEqual(lookup.inserted, []);
  const insert = database(null, null, error);
  assert.equal((await registerCandidateBook(insert.supabase, candidate)).error, error);
});

test("필수 도서 정보가 없으면 등록하지 않는다", async () => {
  const db = database();
  assert.ok((await registerCandidateBook(db.supabase, { ...candidate, title: " " })).error);
  assert.deepEqual(db.inserted, []);
});
