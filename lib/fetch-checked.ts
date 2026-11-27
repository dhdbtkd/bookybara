/** Keep error responses out of success handlers, including responses without JSON. */
export async function fetchChecked(input: RequestInfo | URL, init?: RequestInit) {
  const response = await fetch(input, init);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.error === "string" ? body.error : `요청에 실패했습니다 (HTTP ${response.status}).`);
  }
  return response;
}
