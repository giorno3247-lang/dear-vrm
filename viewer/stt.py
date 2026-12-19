"""Resident faster-whisper transcriber.

Reads one JSON object per line on stdin: {"path": "<audio file>"}
Writes one JSON object per line on stdout: {"text": "..."} or {"error": "..."}
The model is loaded once at startup so each utterance only pays for
inference. First stdout line is {"ready": true} once the model is loaded.
"""
import json
import os
import sys

from faster_whisper import WhisperModel

# Windows consoles default to cp932; force UTF-8 for the JSON pipe.
sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")

MODEL = os.environ.get("WHISPER_MODEL", r"E:\Other\ika_work\whisper-models\small")
DEVICE = os.environ.get("WHISPER_DEVICE", "cpu")
COMPUTE = os.environ.get("WHISPER_COMPUTE", "int8")

model = WhisperModel(MODEL, device=DEVICE, compute_type=COMPUTE)
print(json.dumps({"ready": True}), flush=True)

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    try:
        req = json.loads(line)
        segments, _info = model.transcribe(
            req["path"],
            language="ja",
            beam_size=5,
            vad_filter=True,
            initial_prompt="イカ娘への話しかけ。日常会話。",
        )
        text = "".join(seg.text for seg in segments).strip()
        print(json.dumps({"text": text}, ensure_ascii=False), flush=True)
    except Exception as exc:  # keep the resident process alive
        print(json.dumps({"error": str(exc)}, ensure_ascii=False), flush=True)
