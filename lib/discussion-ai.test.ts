import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { generateDiscussionQuestions, parseDiscussionQuestions, type Provider } from "./discussion-ai";
import { probeOracleModels } from "./cliproxy";

const questions = ["주제는 무엇인가요?", "인물은 어떤가요?", "사회와 어떻게 연결되나요?", "어떤 경험이 떠오르나요?", "다른 해석은 무엇인가요?"];

function env(t: TestContext, key: string, value: string) {
  const previous = process.env[key];
  process.env[key] = value;
  t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
}

test("설명과 코드 블록이 붙은 JSON에서 질문만 읽는다", () => {
  assert.deepEqual(parseDiscussionQuestions(`질문입니다.\n\`\`\`json\n${JSON.stringify(questions)}\n\`\`\``, "stop"), questions);
});

test("잘리거나 잘못된 응답은 질문 목록으로 저장하지 않는다", () => {
  assert.throws(() => parseDiscussionQuestions('["미완성', "length"), /완료되지/);
  assert.throws(() => parseDiscussionQuestions(JSON.stringify(questions), "length"), /완료되지/);
  for (const text of ['["질문",]', '[{"question":"질문"}]', '[]', '[" "]', '답변을 생성하지 못했습니다.']) {
    assert.throws(() => parseDiscussionQuestions(text, "stop"), /질문 목록/);
  }
});

test("HTTP 성공이어도 본문 없는 모델 응답은 사용 가능으로 표시하지 않는다", async (t) => {
  env(t, "CLIPROXY_BASE_URL", "https://oracle.example");
  env(t, "CLIPROXY_API_KEY", "test-key");
  t.mock.method(globalThis, "fetch", async () => Response.json({ choices: [] }));
  const result = await probeOracleModels([{ id: "empty-probe-model", label: "Empty", ownedBy: "anthropic", group: "Anthropic", available: null }]);
  assert.equal(result[0].available, false);
  assert.match(result[0].reason ?? "", /본문/);
});

for (const [provider, expectedUrl, keyName] of [
  ["claude-oracle", "https://oracle.example/v1/chat/completions", "CLIPROXY_API_KEY"],
  ["claude", "https://api.anthropic.com/v1/chat/completions", "ANTHROPIC_API_KEY"],
  ["openai", "https://api.openai.com/v1/chat/completions", "OPENAI_API_KEY"],
] as const) {
  test(`${provider}: 출력 한도 없이 호출하고 질문과 사용량을 반환한다`, async (t) => {
    env(t, keyName, "test-key");
    env(t, "CLIPROXY_BASE_URL", "https://oracle.example/");
    let request: { url: string; body: unknown } | undefined;
    t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      request = { url: String(url), body: JSON.parse(String(init.body)) };
      return Response.json({
        id: "chatcmpl-test", object: "chat.completion", created: 0, model: "test-model",
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(questions), refusal: null } }],
        usage: { prompt_tokens: 8000, completion_tokens: 1800, total_tokens: 9800 },
      });
    });
    const result = await generateDiscussionQuestions(provider as Provider, "test-model", "책 토론 질문을 만들어주세요.");
    assert.deepEqual(result, { questions, inputTokens: 8000, outputTokens: 1800 });
    assert.deepEqual(request, {
      url: expectedUrl,
      body: { model: "test-model", messages: [{ role: "user", content: "책 토론 질문을 만들어주세요." }] },
    });
  });
}

test("모델 사용 확인도 출력 한도 없이 같은 호환 API를 호출한다", async (t) => {
  env(t, "CLIPROXY_BASE_URL", "https://oracle.example");
  env(t, "CLIPROXY_API_KEY", "test-key");
  let request: { url: string; body: unknown } | undefined;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    request = { url: String(url), body: JSON.parse(String(init.body)) };
    return Response.json({ choices: [{ message: { content: "OK" }, finish_reason: "stop" }] });
  });
  const result = await probeOracleModels([{ id: "test-probe-model", label: "Test", ownedBy: "anthropic", group: "Anthropic", available: null }]);
  assert.equal(result[0].available, true);
  assert.deepEqual(request, {
    url: "https://oracle.example/v1/chat/completions",
    body: { model: "test-probe-model", messages: [{ role: "user", content: "Reply with OK only." }] },
  });
});
