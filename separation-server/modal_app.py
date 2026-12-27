"""שרת הפרדת קולות ב-Modal (כרטיס גרפי (L4, ואם אין פנוי A10 או T4), חיוב לפי שנייה). הפעלה: ראו README.md.
מקבל POST עם PCM גולמי (מונו, 16kHz, int16), בכותרת Authorization: Bearer <SEPARATE_TOKEN>.
מחזיר JSON עם שלושה זרמי שמע (base64 של int16)."""
import base64
import os

import modal
from fastapi import Request

app = modal.App("fixai-separate")


def _download():
    from core import load_pipeline, load_embedder
    load_embedder(os.environ["HF_TOKEN"])
    load_pipeline(os.environ["HF_TOKEN"])  # שומר את המודל בתוך התמונה, כדי שהפעלה קרה תהיה מהירה


image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "libsndfile1")
    .pip_install("torch", "torchaudio", "pyannote.audio[separation]==4.2.0", "asteroid==0.5.2", "speechbrain==1.1.2", "transformers",
                 "soundfile", "numpy", "fastapi[standard]")
    .add_local_python_source("core", copy=True)
    .run_function(_download, secrets=[modal.Secret.from_name("fixai-hf")])
)


@app.cls(image=image, gpu=["L4", "A10", "T4"], timeout=300, scaledown_window=300,
         secrets=[modal.Secret.from_name("fixai-hf"), modal.Secret.from_name("fixai-sep-token")])
class Separator:
    @modal.enter()
    def load(self):
        from core import load_pipeline
        from core import load_embedder
        self.pipe = load_pipeline(os.environ["HF_TOKEN"], device="cuda")
        self.emb = load_embedder(os.environ["HF_TOKEN"], device="cuda")

    @modal.fastapi_endpoint(method="GET")
    async def warm(self):
        # מעיר את השרת (טוען את המודל) בלי לעבד כלום; האפליקציה קוראת לזה כשפותחים את חלון ההפרדה
        return {"ok": True}

    @modal.fastapi_endpoint(method="POST")
    async def run(self, request: Request):
        from fastapi import HTTPException
        from core import separate
        if request.headers.get("authorization", "") != "Bearer " + os.environ["SEPARATE_TOKEN"]:
            raise HTTPException(status_code=401, detail="unauthorized")
        body = await request.body()
        if len(body) < 16000 * 2 or len(body) > 16000 * 2 * 40:
            raise HTTPException(status_code=400, detail="segment must be 1-40 seconds")
        out = separate(self.pipe, body)
        return {"sources": [base64.b64encode(b).decode() for b in out["sources"]],
                "overlap_sec": out["overlap_sec"], "channels": out["channels"]}

    @modal.fastapi_endpoint(method="POST")
    async def embed(self, request: Request):
        """טביעות קול: JSON {segs:[base64 של PCM int16 מונו 16kHz]} (עד 12 קטעים, כל אחד 1-12 שניות) -> {emb:[[...]]}"""
        import json
        from fastapi import HTTPException
        from core import embed
        if request.headers.get("authorization", "") != "Bearer " + os.environ["SEPARATE_TOKEN"]:
            raise HTTPException(status_code=401, detail="unauthorized")
        try:
            segs = [base64.b64decode(x) for x in json.loads(await request.body())["segs"]]
        except Exception:
            raise HTTPException(status_code=400, detail="bad body")
        if not segs or len(segs) > 12 or any(len(b) < 16000 * 2 or len(b) > 16000 * 2 * 12 for b in segs):
            raise HTTPException(status_code=400, detail="1-12 segments of 1-12 seconds")
        return {"emb": embed(self.emb, segs)}
