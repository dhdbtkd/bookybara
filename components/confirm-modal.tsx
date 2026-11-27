"use client";

import { toast } from "sonner";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import { btn } from "@/components/admin-ui";

interface Props {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}

export default function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = "확인",
  cancelLabel = "취소",
  destructive = false,
  onConfirm,
  onCancel,
}: Props) {
  const [loading, setLoading] = useState(false);

  async function handleConfirm() {
    if (loading) return;
    setLoading(true);
    try {
      await onConfirm();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "요청을 처리하지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !loading) onCancel(); }}>
      <DialogContent showCloseButton={false} className="toss max-w-[340px] sm:max-w-[340px] rounded-[24px] p-6 gap-0 ring-0 shadow-[0_24px_64px_-16px_rgba(28,26,23,0.28)]">
        <DialogHeader>
          <DialogTitle className="text-[20px] font-bold text-ink leading-snug tracking-tight">{title}</DialogTitle>
        </DialogHeader>
        {description && (
          <p className="text-[15px] text-stone-600 leading-relaxed mt-2">{description}</p>
        )}
        <div className="grid grid-cols-2 gap-2 mt-6">
          <button type="button" onClick={onCancel} disabled={loading} className={btn("gray", "md")}>
            {cancelLabel}
          </button>
          <button type="button" onClick={handleConfirm} disabled={loading} className={btn(destructive ? "primary" : "dark", "md")}>
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? "처리 중" : confirmLabel}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
