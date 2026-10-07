"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

type Member = { id: number; name: string };

interface Props {
  members: Member[];
  selected: number[];
  onChange: (ids: number[]) => void;
  /** 옅은 면 위에 놓일 때. 꺼진 칩을 흰색으로 띄운다. */
  inset?: boolean;
}

export default function MemberMultiSelect({ members, selected, onChange, inset }: Props) {
  function toggle(id: number) {
    onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);
  }

  if (members.length === 0) {
    return <p className="text-[14px] text-stone-500">아직 멤버가 없어요. 멤버를 먼저 추가해주세요.</p>;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {members.map((m) => {
          const isSelected = selected.includes(m.id);
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => toggle(m.id)}
              aria-pressed={isSelected}
              className={cn(
                "inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[14px] font-semibold tap cursor-pointer",
                isSelected
                  ? "bg-brick/10 text-brick ring-1 ring-inset ring-brick/40"
                  : inset
                    ? "bg-white text-stone-700 hover:text-ink"
                    : "bg-parchment text-stone-700 hover:bg-sand/60 hover:text-ink"
              )}
            >
              {isSelected && <Check className="w-4 h-4 flex-shrink-0" />}
              {m.name}
            </button>
          );
        })}
      </div>
      {selected.length > 0 && (
        <p className="text-[13px] text-stone-500">{selected.length}명 골랐어요</p>
      )}
    </div>
  );
}
