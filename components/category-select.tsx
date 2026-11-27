"use client";

import { toast } from "sonner";
import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Tag, Plus } from "lucide-react";

type Category = { id: number; name: string; color: string };

interface Props {
  categories: Category[];
  value: string;
  onChange: (id: string) => void;
  onAddCategory?: (name: string, color: string) => Promise<Category | null>;
}

export default function CategorySelect({ categories, value, onChange, onAddCategory }: Props) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [adding, setAdding] = useState(false);
  const [addName, setAddName] = useState("");
  const [addColor, setAddColor] = useState("#6B7280");
  const [saving, setSaving] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const selected = categories.find((c) => String(c.id) === value);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (
        buttonRef.current?.contains(e.target as Node) ||
        dropdownRef.current?.contains(e.target as Node)
      ) return;
      setOpen(false);
      setAdding(false);
      setAddName("");
      setAddColor("#6B7280");
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function handleOpen() {
    if (buttonRef.current) setRect(buttonRef.current.getBoundingClientRect());
    setOpen((p) => !p);
  }

  async function handleAddConfirm() {
    if (saving || !addName.trim() || !onAddCategory) return;
    setSaving(true);
    try {
      const created = await onAddCategory(addName.trim(), addColor);
      if (created) {
        onChange(String(created.id));
        setAdding(false);
        setAddName("");
        setAddColor("#6B7280");
        setOpen(false);
      }
    } catch {
      toast.error("카테고리를 추가하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  const ITEM_H = 40;
  const MAX_VISIBLE = 6;
  // +1 for "없음", +1 for "추가" button (if onAddCategory provided)
  const extraRows = onAddCategory ? 2 : 1;
  const totalItems = categories.length + extraRows;
  const scrollableItems = categories.length + 1; // "없음" + categories scroll
  const listHeight = Math.min(scrollableItems, MAX_VISIBLE) * ITEM_H + 8 + (onAddCategory ? (adding ? 48 : ITEM_H) : 0);
  const openUpward = rect ? window.innerHeight - rect.bottom - 4 < listHeight : false;

  const dropdown = open && rect && createPortal(
    <div
      ref={dropdownRef}
      style={{
        position: "fixed",
        ...(openUpward
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
        left: rect.left,
        width: rect.width,
        zIndex: 9999,
      }}
      className="rounded-2xl bg-white shadow-[0_12px_40px_-8px_rgba(28,26,23,0.25)] p-1.5 flex flex-col"
    >
      {/* 스크롤 영역: 없음 + 카테고리 목록 */}
      <div style={{ maxHeight: Math.min(scrollableItems, MAX_VISIBLE) * ITEM_H + 8, overflowY: scrollableItems > MAX_VISIBLE ? "auto" : "visible" }}>
        <button
          type="button"
          onClick={() => { onChange(""); setOpen(false); }}
          className="flex w-full items-center gap-2.5 px-3 h-10 rounded-xl text-[15px] text-stone-500 hover:bg-parchment cursor-pointer"
        >
          <span className="w-3 h-3 rounded-full ring-1 ring-inset ring-stone-400 flex-shrink-0" />
          없음
          {!value && <Check className="w-4 h-4 ml-auto text-brick" />}
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => { onChange(String(c.id)); setOpen(false); }}
            className="flex w-full items-center gap-2.5 px-3 h-10 rounded-xl text-[15px] text-ink hover:bg-parchment cursor-pointer"
          >
            <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
            <span className="flex-1 text-left">{c.name}</span>
            {String(c.id) === value && <Check className="w-4 h-4 ml-auto text-brick" />}
          </button>
        ))}
      </div>

      {/* 카테고리 추가 — 구분선 아래 고정 */}
      {onAddCategory && (
        <div className="border-t border-parchment mt-1 pt-1">
          {adding ? (
            <div className="flex items-center gap-1.5 px-2 py-1.5">
              <input
                type="color"
                value={addColor}
                onChange={(e) => setAddColor(e.target.value)}
                className="w-7 h-7 rounded-full border-0 cursor-pointer flex-shrink-0 p-0"
                title="색상"
              />
              <input
                autoFocus
                type="text"
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); handleAddConfirm(); }
                  if (e.key === "Escape") { setAdding(false); setAddName(""); }
                }}
                placeholder="이름 입력"
                maxLength={20}
                className="flex-1 min-w-0 h-9 text-[14px] bg-parchment rounded-lg px-3 outline-none focus:ring-2 focus:ring-brick/30"
              />
              <button
                type="button"
                onClick={handleAddConfirm}
                disabled={!addName.trim() || saving}
                className="h-9 px-3 text-[13px] font-semibold bg-brick text-white rounded-lg cursor-pointer disabled:opacity-40 flex-shrink-0"
              >
                {saving ? "추가 중…" : "추가"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex w-full items-center gap-2.5 px-3 h-10 rounded-xl text-[15px] text-stone-500 hover:bg-parchment hover:text-ink cursor-pointer"
            >
              <Plus className="w-4 h-4 flex-shrink-0" />
              카테고리 추가
            </button>
          )}
        </div>
      )}
    </div>,
    document.body
  );

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={handleOpen}
        className="toss-field flex w-full items-center gap-2.5 cursor-pointer"
      >
        {selected ? (
          <>
            <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: selected.color }} />
            <span className="flex-1 text-left">{selected.name}</span>
          </>
        ) : (
          <>
            <Tag className="w-4 h-4 text-stone-500 flex-shrink-0" />
            <span className="flex-1 text-left text-stone-500">카테고리를 골라주세요</span>
          </>
        )}
        <ChevronDown className="w-5 h-5 text-stone-400 flex-shrink-0" />
      </button>
      {dropdown}
    </div>
  );
}
