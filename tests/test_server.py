import json
import os
import secrets
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from openai import OpenAIError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import app


class HintTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {"OPENAI_API_KEY": secrets.token_hex(16)}, clear=True)
        env.start()
        self.addCleanup(env.stop)
        self.client = app.app.test_client()
        self.body = {"body": {"question_id": "I.1.1", "fullCode": "if x:\n    return x"}}

    def post(self, **kw):
        return self.client.post("/quantumtutorllm", json=self.body, **kw)

    @patch("app.OpenAI")
    def test_request(self, provider):
        response = provider.return_value.__enter__.return_value.responses.create
        response.return_value.output_text = json.dumps({"CONCEPT": "Concept", "HINT": "Hint"})
        for exercise in app.EXERCISES:
            self.body["body"]["question_id"] = exercise
            reply = self.post()
            self.assertEqual(reply.status_code, 200)
            self.assertEqual(json.loads(reply.json["message"])["HINT"], "Hint")
            args = response.call_args.kwargs
            self.assertFalse(args["store"])
            self.assertIn(self.body["body"]["fullCode"], args["input"])
            self.assertIn(app.EXERCISES[exercise]["theory"], args["input"])
            self.assertIn("NEVER GIVE AWAY", args["instructions"])
            self.assertEqual(args["model"], app.DEFAULT_MODEL)

    @patch("app.OpenAI")
    def test_validation(self, provider):
        self.assertEqual(self.post(headers={"Origin": "https://example.org"}).status_code, 403)
        self.assertEqual(self.client.post("/quantumtutorllm", data="abc").status_code, 415)
        self.assertEqual(self.client.post("/quantumtutor", json={}).status_code, 404)
        for key, value, status in [("fullCode", "", 400), ("fullCode", "a"*12001, 400),
                                   ("fullCode", "a"*70000, 413), ("question_id", [], 400),
                                   ("question_id", "I.1.5", 400)]:
            self.body["body"] = {"question_id": "I.1.1", "fullCode": "x", key: value}
            self.assertEqual(self.post().status_code, status)
        provider.assert_not_called()

    @patch("app.OpenAI")
    def test_missing_configuration(self, provider):
        del os.environ["OPENAI_API_KEY"]
        self.assertFalse(self.client.get("/health").json["ready"])
        self.assertEqual(self.post().status_code, 503)
        provider.assert_not_called()

    @patch("app.generate_hint")
    def test_provider_errors(self, generate):
        generate.return_value = "{}"
        self.assertEqual(self.post().status_code, 502)
        generate.side_effect = OpenAIError("private diagnostic detail")
        response = self.post()
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("diagnostic", response.get_data(as_text=True))


if __name__ == "__main__":
    unittest.main()
