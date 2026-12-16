const input = document.querySelector("#endpoint");
const notice = document.querySelector("#notice");
document.querySelector("#open").href = QT.page;
chrome.storage.local.get("endpoint").then(({ endpoint }) => { input.value = endpoint || QT.local; });

document.querySelector("form").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    const endpoint = QT.endpoint(input.value);
    const url = new URL(endpoint);
    if (url.protocol === "https:" &&
        !await chrome.permissions.request({ origins: [url.origin + "/*"] })) {
      throw new Error("Server permission was declined.");
    }
    await chrome.storage.local.set({ endpoint });
    notice.textContent = "Saved. Restart your learning mode on PennyLane.";
  } catch (e) {
    notice.textContent = e.message;
  }
});
