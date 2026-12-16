// Only the background worker can issue requests. No study event endpoint.
function requestHint(url, payload) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(28000),
    body: JSON.stringify(payload)
  });
}
