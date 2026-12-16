// Shared by the service worker, settings and the PennyLane content script.
const QT = Object.freeze({
  page: "https://pennylane.ai/codebook/introduction-to-quantum-computing/all-about-qubits",
  local: "http://127.0.0.1:5000/quantumtutorllm",
  exercises: ["I.1.1", "I.1.2", "I.1.3", "I.1.4"],
  endpoint(value) {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(loopback && url.protocol === "http:")) ||
        url.username || url.password || url.search || url.hash) {
      throw new Error("Use HTTPS or local HTTP, without credentials, query or fragment.");
    }
    return url.href;
  },
  supported(address) {
    const url = new URL(address);
    return url.origin + url.pathname.replace(/\/$/, "") === this.page;
  }
});
