# QuantumTutor Open

## Theory through coding

How does a quantum principle guide a programming decision? QuantumTutor connects the code you submit to the theory behind the exercise. After an unsuccessful attempt, an AI hint explains a concept and suggests a next step. PennyLane continues to evaluate the code and show its own feedback.

<img src="docs/screenshots/modes.png" width="430" alt="The three learning modes with C2 selected and the optional eight-minute timer turned off">

| Mode | PennyLane feedback | Theory panel | AI hints |
| --- | :---: | :---: | :---: |
| C1 · Standard PennyLane | Yes | Visible | Off |
| C2 · Theory through coding | Yes | Hidden | On |
| C3 · Combined support | Yes | Visible | On |

The extension supports [All About Qubits](https://pennylane.ai/codebook/introduction-to-quantum-computing/all-about-qubits) exercises **I.1.1–I.1.4** (normalization, inner products, measurement sampling and unitary operations). Both AI modes use the same conceptual material. The panel setting changes what the learner sees. The optional eight-minute timer starts when each exercise is first visible and does not lock the editor. Restart resets timers and hints and leaves your PennyLane code intact.

## Self-hosted installation

Use current desktop Chrome, Git and Python 3.11. The server and an OpenAI API account are needed only for C2 and C3. C1 works with the extension alone.

### 1. Get the code

~~~sh
git clone https://github.com/jkarolus/QuantumTutor-Open.git
cd QuantumTutor-Open
~~~

Alternatively, download and extract the [source archive](https://github.com/jkarolus/QuantumTutor-Open/archive/refs/heads/main.zip). Run the following commands at the repository root.

### 2. Set up the Python server

**Windows PowerShell**

~~~powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r server/requirements.txt
Copy-Item server/.env.example server/.env
~~~

**macOS or Linux**

~~~sh
python3 -m venv .venv
.venv/bin/python -m pip install -r server/requirements.txt
cp server/.env.example server/.env
~~~

Open `server/.env` in a text editor. Enter your own [OpenAI API key](https://platform.openai.com/api-keys) after `OPENAI_API_KEY=`. The default model is `gpt-5.4-nano`. Set `OPENAI_MODEL` to a Responses API model available to your account if needed. Keep this file private. The extension never needs your OpenAI key. Provider charges may apply.

Start the server and keep the terminal open.

| Platform | Command |
| --- | --- |
| Windows PowerShell | `.\.venv\Scripts\python.exe server/app.py` |
| macOS / Linux | `.venv/bin/python server/app.py` |

Open [the local health check](http://127.0.0.1:5000/health). A true `ready` value indicates that a key is configured. This check does not call OpenAI or validate billing. Restart the server after changing the configuration.

### 3. Install the Chrome extension

1. Open `chrome://extensions` in Chrome and enable **Developer mode**.
2. Choose **Load unpacked** and select the repository's [extension](extension/) directory. Keep this directory in place.
3. Open the extension menu and click **QuantumTutor Open**. The default endpoint is `http://127.0.0.1:5000/quantumtutorllm`. Save any changes.
4. Open [All About Qubits](https://pennylane.ai/codebook/introduction-to-quantum-computing/all-about-qubits), choose a mode and start. Try submitting a non-sensitive, incomplete solution in one of the first four exercises. In C2 or C3 a failed attempt should display **Concept** and **Hint** below the feedback.
5. The mode and timer preferences are remembered locally. After changing the endpoint, restart your mode to use it.

If port 5000 is busy, change `PORT` in `server/.env` and update the endpoint in Chrome to match. For a remote deployment use a trusted HTTPS endpoint and grant permission for that site when prompted. The bundled development server binds to loopback. A remote operator must provide their own production hosting, authentication, rate limiting and cost controls. Do not expose the Flask development server to the Internet.

## What runs where

- **Chrome** observes submissions on the supported exercises. C1 never requests hints. For a failed submission in an AI mode, Chrome sends the exercise ID and the code visible in the editor to the configured endpoint. Requests do not include participant IDs, paste events, survey answers, or browsing histories.
- **Flask** looks up the [exercise and theory notes](server/knowledge/exercises.json) by ID and passes them, the submitted code and the [study prompt](server/prompts/instructions.txt) to the OpenAI Responses API. It does not execute submitted code. The local service does not save submissions or hints, and requests set `store=False`. Your provider's data policies still apply.
- **The extension** displays both fields as text. Hints may be wrong or reveal more than intended. Check the underlying principle and your result.

This release adapts the study implementation for independent practice. It keeps the three support configurations and the original hint instructions. It uses newly written local exercise descriptions and conceptual notes. There is no random assignment, forced progression, survey integration, or study telemetry. The research version requested hints in parallel with grading. This version waits for a failed attempt to avoid sending successful submissions.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No mode dialog | Reload the supported page, disable duplicate builds, and use desktop Chrome. Click the QuantumTutor button to reopen the dialog. |
| No hint | Choose C2 or C3, sign in, and submit non-empty code on I.1.1–I.1.4. Correct submissions do not request hints. |
| Server unavailable | Verify the endpoint, local health check, port and Chrome's site permissions. |
| Provider error | Verify API access, credits and model name. Keep keys out of screenshots and issue reports. |
| Editor changes | PennyLane controls its page structure. If a site update breaks detection, check the selectors in [tutor.js](extension/tutor.js). |

## Development

To add another exercise in this unit, add its identifier to `extension/config.js` and a matching `task` and `theory` entry in `server/knowledge/exercises.json`. Update the mode dialog in `extension/tutor.js`. For another unit, also update the supported page and verify its markup. Reload Chrome's extension and restart the server.

The server accepts a JSON POST at `/quantumtutorllm` with `body.question_id` and `body.fullCode`. The response contains a `message` string encoding a JSON object with `CONCEPT` and `HINT`. To integrate a different model provider, adapt `generate_hint` and its configuration checks in [app.py](server/app.py).

Run these tests with the virtual environment's Python interpreter. Replace `python` below with its full path if the environment is inactive. The tests use a mocked provider and an isolated Chromium profile. Stop your local server first so port 5000 is free.

~~~sh
python -m pip install -r tests/requirements.txt
python -m unittest discover -s tests -v
python -m playwright install chromium
python tests/browser.py
~~~

## Citation and license

Use [CITATION.cff](CITATION.cff) to cite the software. The code and original materials are available under the [MIT License](LICENSE). PennyLane and its Codebook content belong to their respective owners and are accessed on the PennyLane site. This independent project is not affiliated with or endorsed by PennyLane.
