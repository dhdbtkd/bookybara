import assert from "node:assert/strict";
import test from "node:test";
import { fetchChecked } from "./fetch-checked";

test("서버 오류 응답을 성공으로 처리하지 않고, 성공 응답의 본문을 보존한다", async (t) => {
  const request = t.mock.method(globalThis, "fetch");
  request.mock.mockImplementationOnce(async () => Response.json({ error: "저장 실패" }, { status: 409 }));
  await assert.rejects(fetchChecked("/api/test"), /저장 실패/);

  request.mock.mockImplementationOnce(async () => new Response("Bad Gateway", { status: 502 }));
  await assert.rejects(fetchChecked("/api/test"), /HTTP 502/);

  request.mock.mockImplementationOnce(async () => Response.json({ id: 1 }));
  assert.deepEqual(await (await fetchChecked("/api/test")).json(), { id: 1 });
});
