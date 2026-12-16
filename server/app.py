"""QuantumTutor's local hint service. Run from any directory with python app.py."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from openai import OpenAI, OpenAIError

ROOT = Path(__file__).resolve().parent
INSTRUCTIONS = (ROOT / "prompts/instructions.txt").read_text(encoding="utf-8").strip()
EXERCISES = json.loads((ROOT / "knowledge/exercises.json").read_text(encoding="utf-8"))
DEFAULT_MODEL = "gpt-5.4-nano"


def generate_hint(exercise, code):
    """Provider boundary. Never return credentials or upstream diagnostic bodies."""
    client = OpenAI(api_key=os.environ["OPENAI_API_KEY"], timeout=25, max_retries=0)
    prompt = (f"EXERCISE: {exercise['task']}.\n\nCODE: {code}.\n\n"
              f"THEORY: {exercise['theory']}.")
    with client as api:
        response = api.responses.create(
            model=os.getenv("OPENAI_MODEL") or DEFAULT_MODEL,
            instructions=INSTRUCTIONS,
            input=prompt,
            store=False,
        )
        return response.output_text


def create_app():
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 64 * 1024

    @app.after_request
    def no_cache(response):
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/health")
    def health():
        return jsonify(ready=bool(os.getenv("OPENAI_API_KEY", "").strip()))

    @app.post("/quantumtutorllm")
    def hint():
        origin = request.headers.get("Origin")
        if origin and urlsplit(origin).scheme != "chrome-extension":
            return jsonify(error="Use the QuantumTutor extension."), 403
        if not request.is_json:
            return jsonify(error="Expected JSON."), 415
        payload = request.get_json(silent=True)
        body = payload.get("body") if isinstance(payload, dict) else None
        if not isinstance(body, dict):
            return jsonify(error="Missing body."), 400
        exercise_id = body.get("question_id")
        code = body.get("fullCode")
        if not isinstance(exercise_id, str) or exercise_id not in EXERCISES:
            return jsonify(error="Unknown exercise."), 400
        if not isinstance(code, str) or not code.strip() or len(code) > 12000:
            return jsonify(error="Expected 1 to 12000 characters of code."), 400
        if not os.getenv("OPENAI_API_KEY", "").strip():
            return jsonify(error="Configure the server's OPENAI_API_KEY."), 503
        try:
            raw = generate_hint(EXERCISES[exercise_id], code)
            result = json.loads(raw)
            fields = ("CONCEPT", "HINT")
            if not isinstance(result, dict) or not all(
                isinstance(result.get(k), str) and result[k].strip() for k in fields
            ):
                raise ValueError("Invalid response")
        except OpenAIError:
            return jsonify(error="Hint provider unavailable."), 502
        except (ValueError, TypeError):
            return jsonify(error="Invalid hint format."), 502
        # The study extension expects a JSON string inside the message field.
        return jsonify(message=json.dumps({k: result[k] for k in fields}))

    return app


app = create_app()

if __name__ == "__main__":
    load_dotenv(ROOT / ".env")
    host = os.getenv("HOST", "127.0.0.1")
    if host not in {"127.0.0.1", "localhost", "::1"}:
        raise SystemExit("Local use only. Set HOST to a loopback address.")
    app.run(host=host, port=int(os.getenv("PORT", "5000")), debug=False, load_dotenv=False)
