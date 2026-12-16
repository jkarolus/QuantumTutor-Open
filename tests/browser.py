"""Load the actual MV3 extension in a fresh Chromium profile against a local test fixture."""
import json
import os
import secrets
import sys
import tempfile
from pathlib import Path
from threading import Thread

from unittest.mock import patch

from flask import request
from playwright.sync_api import sync_playwright
from werkzeug.serving import make_server

ROOT = Path(__file__).resolve().parents[1]
EXT = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT / "extension"
URL = "https://pennylane.ai/codebook/introduction-to-quantum-computing/all-about-qubits"
sys.path.insert(0, str(ROOT / "server"))
import app

APP = app.create_app()
calls = []


def hint(exercise, code):
    calls.append(request.get_json())
    return json.dumps({"CONCEPT": "<p>Example theory</p>",
                       "HINT": "<img src=x onerror=alert()>Try a revision."})


def test(page, ctx):
    page.route("**/*", lambda route: route.fulfill(content_type="text/html", body="""<!doctype html>
        <title>Exercise fixture</title><div id="topic-theory-container">Theory</div>
        <div class="Accordion"><div class="Accordion__title"><h2>Codercise I.1.1</h2></div>
        <button id="related">Open related theory</button>
        <div class="CoderciseEditor"><form><div class="cm-line">if x:</div>
        <div class="cm-line">    return x</div><button id="run">Submit</button></form>
        <div><div class="CalloutBlock"></div></div></div></div>
        <script>
        document.querySelector("form").onsubmit=e=>{
          e.preventDefault();
          const overlay=document.createElement("span");
          overlay.className="CoderciseEditorOverlay";
          e.target.append(overlay);
          setTimeout(()=>{
            overlay.remove();
            document.querySelector(".CalloutBlock").textContent=window.verdict || "Wrong answer";
          },50);
        }
        </script>""") if route.request.url == URL else route.abort())
    page.goto(URL)
    page.set_default_timeout(4500)
    def start(mode):
        page.locator("input[value="+mode+"]").check()
        page.locator("#start").click()
    start("C1")
    assert page.locator("#topic-theory-container").is_visible()
    page.click("#run")
    page.wait_for_timeout(400)
    assert not calls and not page.locator("qt-hint").count()
    page.click("#switch")
    page.check("#timer")
    start("C2")
    assert not page.locator("#related").is_visible()
    assert not page.locator("#topic-theory-container").is_visible()
    assert "I.1.1" in page.locator("#switch").inner_text()
    page.click("#run")
    page.get_by_text("Try a revision.",exact=False).last.wait_for()
    assert page.locator("qt-hint img").count() == 0
    assert calls == [{"body": {"question_id": "I.1.1", "fullCode": "if x:\n    return x"}}]
    page.click("#switch")
    start("C3")
    assert page.locator("#related").is_visible()
    assert page.locator("#topic-theory-container").is_visible()
    page.evaluate("window.verdict='Correct!'")
    page.click("#run")
    page.wait_for_timeout(400)
    assert len(calls)==1 and not page.locator("qt-hint").count()
    page.evaluate("window.verdict='Wrong answer'")
    page.click("#run")
    page.locator("qt-hint").wait_for()
    page.wait_for_function("document.querySelector('qt-hint')?.shadowRoot.textContent.includes('Example theory')")
    assert len(calls)==2
    page.evaluate("document.querySelector('h2').textContent='Codercise I.1.5'")
    page.click("#run")
    page.wait_for_timeout(400)
    assert len(calls)==2
    page.reload()
    page.locator("#start").wait_for()
    assert page.locator("input[value=C3]").is_checked() and page.locator("#timer").is_checked()
    worker = ctx.service_workers[0]
    prefs = ctx.new_page()
    prefs.goto(worker.url.replace("worker.js", "settings.html"))
    prefs.fill("#endpoint", "http://example.org/hints")
    prefs.click("button")
    assert "HTTPS" in prefs.locator("#notice").inner_text()
    prefs.fill("#endpoint", "http://localhost:5000/quantumtutorllm")
    prefs.click("button")
    prefs.get_by_text("Saved.", exact=False).wait_for()
    prefs.reload()
    prefs.wait_for_function("document.querySelector('#endpoint').value.includes('localhost:5000')")
    prefs.close()
    print("C1/C2/C3, theory, timer, success, failures, scope, safe rendering and restart passed.")


if __name__ == "__main__":
    # Run only against the loopback server and a mocked provider.
    assert 'local: "http://127.0.0.1:5000/quantumtutorllm"' in (EXT / "config.js").read_text(encoding="utf-8")
    with make_server("127.0.0.1", 5000, APP) as server, tempfile.TemporaryDirectory() as profile, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        ctx = pw.chromium.launch_persistent_context(profile, headless=True, channel="chromium",
            args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"])
        try:
            with patch.dict(os.environ, {"OPENAI_API_KEY": secrets.token_hex(16)}), patch.object(app, "generate_hint", hint):
                test(ctx.new_page(), ctx)
        finally:
            ctx.close()
            server.shutdown()
