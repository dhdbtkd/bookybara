"use client";

import { useState } from "react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon } from "lucide-react";

interface Props {
  value: string; // "YYYY-MM-DD"
  onChange: (value: string) => void;
  placeholder?: string;
}

export default function DatePicker({ value, onChange, placeholder = "날짜 선택" }: Props) {
  const [open, setOpen] = useState(false);
  const selected = value ? new Date(value + "T00:00:00") : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className="toss-field flex w-full items-center justify-start gap-2.5 text-left cursor-pointer"
      >
        <CalendarIcon className="h-[18px] w-[18px] shrink-0 text-stone-500" />
        {selected
          ? format(selected, "yyyy년 M월 d일 (EEE)", { locale: ko })
          : <span className="text-stone-500">{placeholder}</span>}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0 rounded-2xl">
        <Calendar
          mode="single"
          selected={selected}
          onSelect={(date) => {
            if (date) {
              const y = date.getFullYear();
              const m = String(date.getMonth() + 1).padStart(2, "0");
              const d = String(date.getDate()).padStart(2, "0");
              onChange(`${y}-${m}-${d}`);
            }
            setOpen(false);
          }}
          locale={ko}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}
