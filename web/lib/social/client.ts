export async function socialApi<T = any>(
  path: string,
  body?: unknown,
): Promise<T> {
  const r = await fetch(`/api/social/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "Something went wrong. Try again.");
  return data;
}
