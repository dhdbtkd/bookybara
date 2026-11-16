import OpenAI from "openai";
import { requireEnv } from "./env";

export type Provider = "claude" | "claude-oracle" | "openai";

export function parseDiscussionQuestions(text: string, finishReason: string | null): string[] {
  if (finishReason === "length") {
    throw new Error("AI 응답이 완료되지 않았습니다. 다시 생성해주세요.");
  }

  let questions: unknown;
  try {
    questions = JSON.parse(text.match(/\[[\s\S]*\]/)?.[0] ?? "");
  } catch {
    throw new Error("AI가 올바른 JSON 질문 목록을 반환하지 않았습니다. 다시 생성해주세요.");
  }
  if (!Array.isArray(questions) || questions.length !== 5 || questions.some((q) => typeof q !== "string" || !q.trim())) {
    throw new Error("AI가 올바른 JSON 질문 목록을 반환하지 않았습니다. 다시 생성해주세요.");
  }
  return questions.map((q: string) => q.trim());
}

export async function generateDiscussionQuestions(provider: Provider, model: string, prompt: string) {
  const client = new OpenAI(
    provider === "claude-oracle"
      ? { apiKey: requireEnv("CLIPROXY_API_KEY"), baseURL: `${requireEnv("CLIPROXY_BASE_URL").replace(/\/+$/, "")}/v1` }
      : provider === "claude"
        ? { apiKey: requireEnv("ANTHROPIC_API_KEY"), baseURL: "https://api.anthropic.com/v1" }
        : { apiKey: requireEnv("OPENAI_API_KEY") }
  );
  const res = await client.chat.completions.create({ model, messages: [{ role: "user", content: prompt }] });
  const choice = res.choices[0];
  if (choice?.message.refusal) throw new Error("AI가 질문 생성을 거절했습니다. 입력 내용을 확인해주세요.");
  return {
    questions: parseDiscussionQuestions(choice?.message.content ?? "", choice?.finish_reason ?? null),
    inputTokens: res.usage?.prompt_tokens ?? 0,
    outputTokens: res.usage?.completion_tokens ?? 0,
  };
}
