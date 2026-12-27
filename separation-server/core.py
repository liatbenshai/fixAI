"""הפרדת דיבור חופף עם pyannote speech-separation-ami-1.0 (מודל לישיבות, רישיון MIT).
הליבה כאן נקייה משירות הענן, כך שאפשר להריץ אותה גם על מחשב רגיל לבדיקה."""
import numpy as np

MODEL = "pyannote/speech-separation-ami-1.0"
RATE = 16000


def _patch_speechbrain():
    # pyannote 4.2 מעביר ל-speechbrain 1.1 פרמטרים שהוא לא מכיר; מסירים אותם
    from speechbrain.inference.interfaces import Pretrained
    if getattr(Pretrained, "_fixai_patched", False):
        return
    orig = Pretrained.__init__

    def init(self, *a, **k):
        for x in ("token", "revision", "cache_dir", "huggingface_cache_dir"):
            k.pop(x, None)
        ro = k.get("run_opts")
        if ro and "device" in ro:
            ro["device"] = str(ro["device"])
        return orig(self, *a, **k)

    Pretrained.__init__ = init
    Pretrained._fixai_patched = True


def load_pipeline(token, device=None):
    import torch
    from pyannote.audio import Pipeline
    _patch_speechbrain()
    p = Pipeline.from_pretrained(MODEL, token=token)
    if device is not None:
        p.to(torch.device(device))
    return p


def separate(pipe, pcm16: bytes, keep=2):
    """pcm16: מונו 16kHz int16. מחזיר {'sources':[int16 bytes...], 'overlap_sec':float, 'channels':int}.
    מחזיר את `keep` הערוצים החזקים ביותר, ועוד ערוץ 'שאר' שמחבר את כל היתר (כך הצלחנו להבין דובר שלישי)."""
    import torch
    x = np.frombuffer(pcm16, dtype="<i2").astype("float32") / 32768.0
    diar, src = pipe({"waveform": torch.from_numpy(x)[None], "sample_rate": RATE})
    s = np.asarray(src.data)[: len(x)]
    if s.ndim != 2 or s.shape[0] < 2:
        raise ValueError("unexpected separation output")
    energy = (s ** 2).sum(0)
    order = np.argsort(-energy)
    main = [s[:, j] for j in order[:keep]]
    rest = s[:, order[keep:]].sum(1) if s.shape[1] > keep else np.zeros(len(s), "float32")
    outs = main + [rest]
    # כל זרם מנורמל לשיא 0.9 כדי שיהיה נוח להשמעה
    res = []
    for o in outs:
        p = float(np.abs(o).max())
        o = o * (0.9 / p) if p > 1e-6 else o
        res.append((np.clip(o, -1, 1) * 32767).astype("<i2").tobytes())
    # שניות שבהן לפחות שני ערוצים פעילים
    fr = RATE // 10
    k = len(s) // fr
    e = np.sqrt((s[: k * fr].reshape(k, fr, -1) ** 2).mean(1))
    act = e > 0.15 * float(np.sqrt((x ** 2).mean()) + 1e-9)
    return {"sources": res, "overlap_sec": round(float((act.sum(1) >= 2).sum()) / 10, 1), "channels": int(s.shape[1])}


EMB_MODEL = "pyannote/wespeaker-voxceleb-resnet34-LM"


def load_embedder(token, device=None):
    """מודל טביעת קול (wespeaker): וקטור אחד לכל קטע דיבור, להשוואה בין קולות."""
    import torch
    from pyannote.audio import Model, Inference
    m = Model.from_pretrained(EMB_MODEL, token=token)
    if device is not None:
        m.to(torch.device(device))
    return Inference(m, window="whole", device=torch.device(device) if device else None)


def embed(inf, pcm_list):
    """pcm_list: רשימת קטעי int16 (מונו 16kHz). מחזיר רשימת וקטורים (כל אחד מנורמל ל-1)."""
    import torch
    out = []
    for b in pcm_list:
        x = np.frombuffer(b, dtype=np.int16).astype(np.float32) / 32768.0
        e = np.asarray(inf({"waveform": torch.from_numpy(x)[None], "sample_rate": RATE}), dtype=np.float64).ravel()
        n = float(np.linalg.norm(e)) or 1.0
        out.append([round(float(v) / n, 5) for v in e])
    return out
