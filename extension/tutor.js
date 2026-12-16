// Isolated content script. PennyLane remains responsible for running and grading code.
(() => {
  const title = ".Accordion__title h2";
  const selector = ".CoderciseEditor > div > div";
  const theoryFlag = "data-qt-no-panel";
  const app = document.createElement("qt-tutor");
  const root = app.attachShadow({ mode: "open" });
  // This template is static. All provider and page content is rendered as text.
  root.innerHTML = `
    <style>
      :host { all: initial; font: 15px/1.45 system-ui,sans-serif; color: #18334c; }
      * { box-sizing: border-box; }
      button, input { font: inherit; cursor: pointer; accent-color: #087568; }
      button { background: transparent; color: #096960; border: 0; border-radius: 9px;
               padding: 10px 14px; font-weight: 650; }
      button:focus-visible, input:focus-visible { outline: 3px solid #45a5ee; outline-offset: 3px; }
      #switch, #start { color: white; background: #086c62; }
      #switch { position: fixed; z-index: 2147483645; right: 20px; bottom: 20px;
                box-shadow: 0 3px 14px #18334c36; border-radius: 24px; padding: 12px 19px; }
      #start { min-width: 135px; }
      #start:hover, #switch:hover { background: #05514b; }
      dialog { background: #fff; color: #18334c; border-radius: 18px; border: 0;
               width: min(475px, 94vw); max-height: 94vh; padding: 26px; margin: auto;
               box-shadow: 0 12px 55px #132f4850; }
      dialog::backdrop { background: #0825409c; }
      h1 { margin: 3px 0 4px; font: 680 25px/1.24 system-ui,sans-serif; letter-spacing: -.5px; }
      small { color: #087568; font: 720 12px system-ui; letter-spacing: 1.4px; }
      p { font-size: 14px; margin: 6px 0 18px; color: #485e71; }
      label { display: flex; align-items: center; gap: 12px; cursor: pointer; }
      label.mode { padding: 11px; border: 1px solid #c8d6df; border-radius: 11px; margin: 8px 0; }
      label.mode:has(:checked) { border-color: #087568; background: #eef9f7; box-shadow: inset 0 0 0 1px #087568; }
      label span span { display: block; color: #475f75; font-size: 13px; }
      label input { width: 17px; height: 17px; flex: none; }
      #time { margin: 16px 0; font-size: 14px; }
      #data { font-size: 13px; background: #f1f5f8; padding: 11px; border-radius: 8px;
              overflow-wrap: anywhere; min-height: 60px; }
      footer { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
      #cancel { font-size: 13px; color: #51677c; }
      #settings { padding-left: 0; font-size: 13px; }
    </style>
    <button id="switch" type="button">QuantumTutor · Choose mode</button>
    <dialog aria-labelledby="heading">
      <small>QUANTUMTUTOR</small>
      <h1 id="heading">Choose a learning mode</h1>
      <p>All About Qubits · Exercises I.1.1–I.1.4</p>
      <label class="mode"><input type="radio" name="mode" value="C1" checked>
        <span><b>C1 · Standard PennyLane</b><span>Theory panel and standard feedback</span></span></label>
      <label class="mode"><input type="radio" name="mode" value="C2">
        <span><b>C2 · Theory through coding</b><span>AI hints with the theory panel hidden</span></span></label>
      <label class="mode"><input type="radio" name="mode" value="C3">
        <span><b>C3 · Combined support</b><span>AI hints alongside the theory panel</span></span></label>
      <label id="time"><input type="checkbox" id="timer">8-minute practice timer per exercise</label>
      <p id="data"></p>
      <footer>
        <button id="settings">Server settings</button>
        <button id="cancel">Cancel</button>
        <button id="start">Start</button>
      </footer>
    </dialog>`;
  const $ = sel => root.querySelector(sel);
  const dialog = $("dialog");
  let active = null;
  let endpoint = QT.local;
  let pending = new Map();
  let starts = new Map();
  let mounted = false;

  function exerciseId(box) {
    return box.querySelector(title)?.textContent.match(/\bI\.1\.\d+\b/)?.[0];
  }

  function showDataNotice() {
    $("#data").textContent = $("input:checked").value === "C1"
      ? "No code is sent to QuantumTutor. PennyLane handles submissions as usual."
      : "After an unsuccessful attempt, QuantumTutor sends your code and exercise ID to " +
        endpoint + " for an AI hint. Only use non-sensitive code.";
  }

  async function choose() {
    const saved = await chrome.storage.local.get(["mode", "timer", "endpoint"]);
    if (!mounted) return;
    if (["C1","C2","C3"].includes(saved.mode)) {
      $('input[value="' + saved.mode + '"]').checked = true;
    }
    $("#timer").checked = !!saved.timer;
    endpoint = saved.endpoint || QT.local;
    $("#start").textContent = active ? "Restart" : "Start";
    showDataNotice();
    if (!dialog.open) dialog.showModal();
  }
  $("#switch").onclick = choose;
  $("#settings").onclick = () => chrome.runtime.sendMessage({ type: "settings" });
  $("#cancel").onclick = () => dialog.close();
  dialog.onchange = showDataNotice;
  $("#start").onclick = () => {
    const mode = $('input[name="mode"]:checked').value;
    const timer = $("#timer").checked;
    reset();
    active = { mode, timer, endpoint };
    chrome.storage.local.set({ mode, timer });
    dialog.close();
    document.documentElement.toggleAttribute(theoryFlag, mode === "C2");
    refresh();
  };

  function reset() {
    active = null;
    document.documentElement.removeAttribute(theoryFlag);
    document.querySelectorAll("[data-qt-theory-control]").forEach(b => b.removeAttribute("data-qt-theory-control"));
    document.querySelectorAll("qt-hint").forEach(el => el.remove());
    pending.forEach(job => job.stop());
    pending.clear();
    starts.clear();
    $("#switch").textContent = "QuantumTutor · Choose mode";
  }

  function refresh() {
    if (!active) return;
    if (active.mode === "C2") {
      for (const b of document.querySelectorAll("button")) {
        if (/^(open related theory|theory)$/i.test(b.textContent.trim())) {
          b.setAttribute("data-qt-theory-control", "");
        }
      }
    }
    let label = "QuantumTutor · " + active.mode;
    if (active.timer) {
      for (const box of document.querySelectorAll(".Accordion")) {
        const id = exerciseId(box);
        if (!QT.exercises.includes(id) || !box.querySelector(".CoderciseEditor")?.getClientRects().length) continue;
        if (!starts.has(id)) starts.set(id, Date.now());
        const seconds = Math.max(0, 480 - Math.floor((Date.now() - starts.get(id)) / 1000));
        label += " · " + id + "  " + (seconds
          ? Math.floor(seconds/60) + ":" + String(seconds%60).padStart(2, "0")
          : "Time up");
        break;
      }
    }
    if ($("#switch").textContent !== label) $("#switch").textContent = label;
  }

  function syncPage() {
    if (QT.supported(location.href)) {
      if (!mounted) {
        mounted = true;
        document.body.append(app);
        choose();
      }
      refresh();
    } else if (mounted) {
      mounted = false;
      reset();
      dialog.close();
      app.remove();
    }
  }

  function plainText(value) {
    // No remote markup, scripts, styles, or subresources reach the document.
    const trimmed = value.replace(/<\/?[a-z][^>]*>/gi, "");
    return trimmed.replace(/&(lt|gt|amp|quot|#39);/g, (_, key) =>
      ({ lt: "<", gt: ">", amp: "&", quot: '"', "#39": "'" })[key]).trim();
  }

  function display(box, result) {
    let host = box.querySelector("qt-hint");
    if (!host) {
      host = document.createElement("qt-hint");
      host.attachShadow({mode:"open"});
      const feedback = box.querySelector(".CoderciseEditor .CalloutBlock");
      if (feedback) feedback.after(host);
      else (box.querySelector(".CoderciseEditor") || box).append(host);
    }
    const card = document.createElement("aside");
    card.setAttribute("role", "status");
    card.style.cssText = "background:#eef6ff;color:#12375b;border-left:4px solid #296da9;border-radius:8px;padding:14px 16px;font:15px/1.5 system-ui;overflow-wrap:anywhere;white-space:pre-wrap;";
    for (const [heading, value] of (result.hint
      ? [["Concept",result.concept],["Hint",result.hint]]
      : [["QuantumTutor",result.error || "Preparing a hint…"]])) {
      const tag = document.createElement("strong");
      tag.style.cssText = "display:block;color:#175a91;font-size:13px;";
      if (card.childElementCount) tag.style.marginTop = "10px";
      tag.textContent = heading;
      card.append(tag, document.createTextNode(plainText(value)));
    }
    host.shadowRoot.replaceChildren(card);
  }

  // Wait for a fresh verdict. A stale message from a previous attempt is insufficient.
  document.addEventListener("submit", event => {
    if (!active || active.mode === "C1" || !QT.supported(location.href) || dialog.open) return;
    const form = event.target;
    const box = form.closest(".Accordion");
    const exercise = box && exerciseId(box);
    if (!QT.exercises.includes(exercise)) return;
    pending.get(box)?.stop();
    box.querySelector("qt-hint")?.remove();
    const code = Array.from(form.querySelectorAll(".cm-line"), l => l.textContent).join("\n");
    if (!code.trim()) return;
    const session = active;
    const overlay = ".CoderciseEditorOverlay";
    const verdict = () => box.querySelector(selector) || box.querySelector(".CoderciseEditor .CalloutBlock");
    const previous = verdict();
    const previousText = previous?.textContent;
    let busy = !!box.querySelector(overlay);
    let settle;
    const observer = new MutationObserver(changes => {
      if (box.querySelector(overlay)) {
        busy = true;
        clearTimeout(settle);
        return;
      }
      const node = verdict();
      if (!node?.textContent.trim()) return;
      const updated = changes.some(change => node.contains(change.target));
      if (!busy && !updated && node === previous && node.textContent === previousText) return;
      clearTimeout(settle);
      settle = setTimeout(async () => {
        if (!node.isConnected || box.querySelector(overlay)) return;
        const text = node.textContent.trim();
        if (!text || /^(running|checking|evaluating|loading)/i.test(text)) return;
        stop();
        if (/^correct(?:[!.]|$)/i.test(text)) {
          pending.delete(box);
          return;
        }
        display(box, {});
        let result;
        try {
          result = await chrome.runtime.sendMessage({
            type: "hint", exercise, code, endpoint: session.endpoint
          });
        } catch {
          result = {error:"Reload the page to reconnect to QuantumTutor."};
        }
        if (pending.get(box) === job && active === session && box.isConnected && QT.supported(location.href)) {
          display(box, result);
          pending.delete(box);
        }
      }, 120);
    });
    const limit = setTimeout(() => { stop(); pending.delete(box); }, 45000);
    function stop() {
      observer.disconnect();
      clearTimeout(limit);
      clearTimeout(settle);
    }
    const job = { stop };
    pending.set(box, job);
    observer.observe(box, { subtree: true, childList: true, characterData: true });
  }, true);

  const layout = new MutationObserver(() => {
    if (active?.mode === "C2") refresh();
  });
  layout.observe(document.body, { childList: true, subtree: true });
  setInterval(syncPage, 1000);
  syncPage();
})();
