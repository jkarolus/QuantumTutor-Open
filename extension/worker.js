importScripts("config.js", "transport.js");

async function getHint(message, sender) {
  if (!sender.tab || sender.frameId !== 0 || !QT.supported(sender.url) ||
      !QT.exercises.includes(message.exercise) || typeof message.code !== "string" ||
      !message.code.trim() || message.code.length > 12000) {
    return { error: "Check the exercise and submit a non-empty solution (up to 12,000 characters)." };
  }
  const { endpoint = QT.local } = await chrome.storage.local.get("endpoint");
  const url = QT.endpoint(endpoint);
  // A settings change must not silently redirect code from an active session.
  if (message.endpoint !== url) return { error: "Server changed. Restart the learning mode." };
  const response = await requestHint(url, {
    body: { question_id: message.exercise, fullCode: message.code }
  });
  if (!response.ok) {
    const help = {
      401: "The server rejected access. Contact the server operator.",
      403: "Access denied. Check with the server operator.",
      429: "Too many requests. Wait a moment and try again.",
      502: "Hint generation failed. Check your model and provider settings.",
      503: "The server is not configured. Check its OpenAI key."
    };
    return { error: help[response.status] || "Hint service unavailable (" + response.status + ")." };
  }
  const data = await response.json();
  const raw = typeof data.message === "string" ? data.message.trim() : "";
  const result = JSON.parse(raw.replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi, ""));
  if (!["CONCEPT", "HINT"].every(k => typeof result[k] === "string" && result[k].trim())) {
    throw new Error("Invalid hint");
  }
  return { concept: result.CONCEPT, hint: result.HINT };
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type === "settings") {
    chrome.runtime.openOptionsPage().then(() => respond(true));
    return true;
  }
  if (message.type !== "hint") return false;
  getHint(message, sender).then(respond).catch(() => respond({
    error: "No hint received. Check that the server is running and accessible."
  }));
  return true;
});
