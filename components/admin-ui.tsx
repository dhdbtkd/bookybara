"use client";

import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * 관리자 화면의 토스식 조각들.
 * 테두리 대신 흰 면과 여백으로 묶고, 글자 굵기와 크기로 위계를 만든다.
 * 색은 기존 팔레트(brick·ink·cream…)만 쓴다. 토스의 파랑 자리에 brick 이 들어간다.
 */

type BtnVariant = "primary" | "weak" | "gray" | "dark" | "danger";
type BtnSize = "lg" | "md" | "sm";

const BTN_VARIANT: Record<BtnVariant, string> = {
  primary: "bg-brick text-white hover:bg-[color-mix(in_oklab,var(--color-brick)_88%,black)]",
  weak: "bg-brick/10 text-brick hover:bg-brick/15",
  gray: "bg-parchment text-stone-700 hover:bg-sand/70 hover:text-ink",
  dark: "bg-ink text-white hover:bg-ink/90",
  danger: "bg-brick/8 text-brick hover:bg-brick/15",
};

const BTN_SIZE: Record<BtnSize, string> = {
  lg: "h-14 px-6 rounded-2xl text-[16px] gap-2",
  md: "h-12 px-5 rounded-[14px] text-[15px] gap-1.5",
  sm: "h-9 px-3.5 rounded-[10px] text-[13px] gap-1",
};

/** 버튼 클래스. 화면마다 버튼 모양이 달라지지 않도록 여기서만 정한다. */
export function btn(variant: BtnVariant = "primary", size: BtnSize = "md", className?: string) {
  return cn(
    "inline-flex items-center justify-center font-semibold whitespace-nowrap tap cursor-pointer select-none",
    "disabled:opacity-40 disabled:cursor-not-allowed [&_svg]:shrink-0",
    BTN_VARIANT[variant],
    BTN_SIZE[size],
    className
  );
}

/** 아이콘만 있는 동그란 버튼. 라벨은 꼭 넘긴다. */
export function iconBtn(tone: "default" | "danger" = "default", className?: string) {
  return cn(
    "w-10 h-10 inline-flex items-center justify-center rounded-full tap cursor-pointer flex-shrink-0",
    tone === "danger"
      ? "text-stone-500 hover:text-brick hover:bg-brick/8"
      : "text-stone-500 hover:text-ink hover:bg-parchment",
    className
  );
}

export function PageHeader({
  title, description, action,
}: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2 pb-2 md:pt-4">
      <div className="min-w-0">
        <h1 className="text-[26px] md:text-[30px] font-bold tracking-tight text-ink leading-tight">{title}</h1>
        {description && <p className="text-[15px] text-stone-600 mt-2 leading-relaxed">{description}</p>}
      </div>
      {/* 좁은 화면에선 제목 아래로 내려와 너비를 나눠 갖는다 */}
      {action && <div className="flex gap-2 flex-shrink-0 [&>*]:flex-1 sm:[&>*]:flex-none">{action}</div>}
    </header>
  );
}

export function Card({
  title, description, action, children, className,
}: {
  title?: React.ReactNode; description?: string; action?: React.ReactNode;
  children: React.ReactNode; className?: string;
}) {
  return (
    <section className={cn("bg-white rounded-[24px] p-5 md:p-7", className)}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="min-w-0">
            {title && <h2 className="text-[18px] font-bold text-ink tracking-tight">{title}</h2>}
            {description && <p className="text-[14px] text-stone-600 mt-1">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold text-stone-600">{label}</span>
        {hint && <span className="text-[12px] text-stone-500">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export function EmptyState({ icon, text, action }: { icon?: React.ReactNode; text: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      {icon && (
        <div className="w-14 h-14 rounded-2xl bg-parchment text-stone-500 flex items-center justify-center mb-4">
          {icon}
        </div>
      )}
      <p className="text-[15px] text-stone-600">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** 회색 판 위에서 흰 알약이 미끄러지는 선택기. 탭과 상태 전환에 같이 쓴다. */
export function Segmented<T extends string>({
  options, value, onChange, layoutId, disabled, size = "md", className,
}: {
  options: readonly { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  layoutId: string;
  disabled?: boolean;
  size?: "md" | "sm";
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div className={cn("flex gap-1 bg-parchment rounded-[14px] p-1", className)} role="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            disabled={disabled}
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative flex-1 inline-flex items-center justify-center gap-1.5 font-semibold rounded-[10px] tap cursor-pointer whitespace-nowrap",
              size === "md" ? "h-10 px-4 text-[14px]" : "h-8 px-3 text-[12px]",
              on ? "text-ink" : "text-stone-500 hover:text-stone-700"
            )}
          >
            {on && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-[10px] bg-white shadow-[0_1px_3px_rgba(28,26,23,0.08)]"
                transition={reduceMotion ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.35 }}
              />
            )}
            <span className="relative inline-flex items-center gap-1.5">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** 켜고 끄는 스위치. 체크박스 대신 쓴다. */
export function Switch({
  checked, onChange, label, description,
}: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode; description?: string }) {
  return (
    <label className="flex items-center justify-between gap-4 py-2 cursor-pointer select-none">
      <span className="min-w-0">
        <span className="block text-[15px] font-medium text-ink">{label}</span>
        {description && <span className="block text-[13px] text-stone-500 mt-0.5">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative w-[50px] h-[30px] rounded-full flex-shrink-0 transition-colors duration-200 cursor-pointer",
          checked ? "bg-brick" : "bg-stone-400/60"
        )}
      >
        <span
          className={cn(
            "absolute top-[3px] left-[3px] w-6 h-6 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[var(--ease-out-strong)]",
            checked && "translate-x-5"
          )}
        />
      </button>
    </label>
  );
}

/** 상태 표시 배지. 색은 의미별로 셋만 둔다. */
export function Badge({ tone = "gray", children }: { tone?: "gray" | "brick" | "pine"; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center h-6 px-2 rounded-md text-[12px] font-semibold flex-shrink-0",
        tone === "brick" && "bg-brick/10 text-brick",
        tone === "pine" && "bg-pine/10 text-pine",
        tone === "gray" && "bg-parchment text-stone-600"
      )}
    >
      {children}
    </span>
  );
}

/** 모바일에선 아래에서 올라오는 시트, 넓은 화면에선 가운데 대화상자. DialogContent 에 붙인다. */
export const SHEET = "toss toss-sheet";
