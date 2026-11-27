"use client";

import { fetchChecked } from "@/lib/fetch-checked";
import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { btn } from "@/components/admin-ui";
import { toast } from "sonner";

const ERRORS: Record<string, string> = {
  missing_code: "구글 로그인이 중간에 끊겼습니다. 다시 시도해주세요.",
  exchange_failed: "구글 로그인 세션을 만들지 못했습니다. 다시 시도해주세요.",
};

export default function AdminLogin({ signedInAs }: { signedInAs?: string | null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = loading || signingOut || googleLoading || refreshing;
  const error = searchParams.get("error");

  async function handleGoogle() {
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback?next=/admin` },
      });
      if (error) throw error;
    } catch {
      toast.error("구글 로그인을 시작하지 못했습니다.");
      setGoogleLoading(false);
    }
  }

  async function handleSignOut() {
    if (busy) return;
    setSigningOut(true);
    try {
      await fetchChecked("/api/admin/logout", { method: "POST" });
      startRefresh(() => router.refresh());
    } catch {
      toast.error("로그아웃하지 못했습니다. 다시 시도해주세요.");
    } finally {
      setSigningOut(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setLoading(true);
    try {
      await fetchChecked("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      startRefresh(() => router.refresh());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "로그인에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="toss w-full max-w-[400px] mx-auto mt-10 md:mt-20">
      <div className="bg-white rounded-[28px] px-6 py-8 md:px-8 md:py-10">
        <p className="text-[14px] font-semibold text-stone-500">책피바라</p>
        <h1 className="text-[26px] font-bold text-ink tracking-tight leading-snug mt-1">
          관리자 계정으로<br />로그인해주세요
        </h1>

        <div className="mt-8 space-y-3">
          {error && (
            <p className="text-[14px] text-brick bg-brick/8 rounded-2xl px-4 py-3 leading-relaxed">
              {ERRORS[error] ?? "로그인 중 문제가 생겼어요."}
            </p>
          )}

          {/* 관리자 목록에 없는 계정으로 들어온 경우 — 왜 막혔는지 알려준다 */}
          {signedInAs && (
            <div className="text-[14px] text-stone-700 bg-parchment rounded-2xl px-4 py-3.5 leading-relaxed">
              <p>
                <span className="font-semibold text-ink">{signedInAs}</span> 계정은 관리자가 아니에요.
              </p>
              <button disabled={busy} onClick={handleSignOut} className="mt-1.5 font-semibold text-brick cursor-pointer tap">
                {signingOut || refreshing ? "계정 전환 중…" : "다른 계정으로 로그인"}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogle}
            disabled={busy}
            className={btn("gray", "lg", "w-full bg-white ring-1 ring-inset ring-sand hover:bg-parchment text-ink")}
          >
            {googleLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <GoogleMark />}
            {googleLoading ? "구글로 이동하는 중" : "구글로 계속하기"}
          </button>

          {showPassword ? (
            <form onSubmit={handleLogin} className="space-y-3 pt-3">
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="비밀번호"
                aria-label="비밀번호"
                autoFocus
              />
              <button type="submit" className={btn("primary", "lg", "w-full")} disabled={busy || !password}>
                {loading || refreshing ? "로그인 중…" : "로그인"}
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowPassword(true)}
              className="w-full h-11 text-center text-[14px] font-medium text-stone-500 hover:text-ink cursor-pointer tap"
            >
              비밀번호로 로그인
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9z" />
      <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.1-4 1.1-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.4 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.4a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z" />
    </svg>
  );
}
