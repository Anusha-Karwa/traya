"""Speaker / overlap review for one consultation recording + its transcript.

  python pipeline.py CALL_DIR --audio REC.m4a --transcript T.json   # first run (copies inputs into CALL_DIR)
  python pipeline.py CALL_DIR                                       # re-run after editing CALL_DIR/review.json

Stages are cached in CALL_DIR; delete a stage's output to redo it. Nothing leaves the machine:
ECAPA speaker embeddings + SepFormer speech separation run locally on CPU.
Output: CALL_DIR/<name>_speaker_review.xlsx
"""
import argparse, glob, json, os, re, shutil, subprocess, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import cues

SR = 16000
MODELS = os.environ.get("SPEAKER_REVIEW_MODELS", os.path.join(HERE, "data", "_models"))
fmt = lambda x: f"{int(x // 60):02d}:{x % 60:05.2f}"


def log(*a):
    print("[pipeline]", *a, flush=True)


# ------------------------------------------------------------------ prep
def parse_transcript(path):
    ext = os.path.splitext(path)[1].lower()
    segs = []
    if ext == ".json":
        d = json.load(open(path))
        raw = d.get("transcript", {}).get("segments") or d.get("segments") or d
        for i, x in enumerate(raw, 1):
            role = (x.get("speaker_role") or x.get("speaker") or "").strip().lower()
            segs.append(dict(id=x.get("segment_id", i), start=float(x["start_time"] if "start_time" in x else x["start"]),
                             end=float(x["end_time"] if "end_time" in x else x["end"]), text=x.get("text", "").strip(), src=role))
    elif ext in (".srt", ".vtt"):
        txt = open(path, encoding="utf-8").read().replace("\r", "")
        ts = r"(\d+):(\d\d):(\d\d)[,.](\d+)"
        for i, m in enumerate(re.finditer(ts + r"\s*-->\s*" + ts + r"[^\n]*\n(.*?)(?:\n\n|\Z)", txt, re.S), 1):
            g = m.groups(); s = int(g[0]) * 3600 + int(g[1]) * 60 + int(g[2]) + float("0." + g[3]); e = int(g[4]) * 3600 + int(g[5]) * 60 + int(g[6]) + float("0." + g[7])
            body = " ".join(g[8].split("\n")); spk = ""
            mm = re.match(r"^\s*(?:<v\s+([^>]+)>|([A-Za-z ]{2,20}):)\s*(.*)$", body)
            if mm: spk = (mm.group(1) or mm.group(2) or "").strip().lower(); body = mm.group(3)
            segs.append(dict(id=i, start=s, end=e, text=re.sub(r"<[^>]+>", "", body).strip(), src=spk))
    elif ext == ".csv":
        import csv
        for i, r in enumerate(csv.DictReader(open(path, encoding="utf-8")), 1):
            k = {c.lower().strip(): v for c, v in r.items()}
            segs.append(dict(id=i, start=float(k.get("start") or k.get("start_time")), end=float(k.get("end") or k.get("end_time")),
                             text=(k.get("text") or k.get("transcript") or "").strip(), src=(k.get("speaker") or k.get("speaker_role") or "").lower()))
    else:
        raise SystemExit(f"unsupported transcript format {ext}")
    segs.sort(key=lambda x: x["start"])
    def role(s):
        if any(w in s for w in ("coach", "agent", "staff", "receptionist", "advisor", "expert")): return "Coach"
        if any(w in s for w in ("customer", "client", "patient", "user", "caller")): return "Customer"
        return None
    for x in segs: x["src_label"] = role(x["src"])
    return segs


def prep(D, audio, transcript):
    os.makedirs(D, exist_ok=True)
    if audio:
        shutil.copy(audio, os.path.join(D, "audio" + os.path.splitext(audio)[1]))
    if transcript:
        shutil.copy(transcript, os.path.join(D, "transcript" + os.path.splitext(transcript)[1]))
        json.dump(dict(name=re.sub(r"^[0-9a-f]{8}-", "", os.path.splitext(os.path.basename(transcript))[0])), open(f"{D}/meta.json", "w"))
    a = glob.glob(f"{D}/audio.*"); t = glob.glob(f"{D}/transcript.*")
    if not a or not t: raise SystemExit("need --audio and --transcript on the first run")
    if not os.path.exists(f"{D}/a16.wav"):
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", a[0], "-ac", "1", "-ar", str(SR), f"{D}/a16.wav"], check=True)
    segs = parse_transcript(t[0])
    json.dump(segs, open(f"{D}/segments.json", "w"), ensure_ascii=False)
    with open(f"{D}/lines.txt", "w") as f:
        for x in segs: f.write(f"{x['id']}|{x['start']:.2f}-{x['end']:.2f}|{x['src'] or '-'}|{x['text']}\n")
    log(len(segs), "transcript lines; labels in transcript:", sorted({x['src'] for x in segs}))
    return segs


# ------------------------------------------------------------------ embeddings
def load_audio(D):
    import soundfile as sf
    w, sr = sf.read(f"{D}/a16.wav", dtype="float32"); assert sr == SR; return w


def embed(D):
    if os.path.exists(f"{D}/win.npz"): return
    import torch
    from speechbrain.inference.speaker import EncoderClassifier
    torch.set_num_threads(os.cpu_count() or 4)
    enc = EncoderClassifier.from_hparams("speechbrain/spkrec-ecapa-voxceleb", savedir=f"{MODELS}/ecapa", run_opts={"device": "cpu"})
    w = load_audio(D); win, hop = int(1.5 * SR), int(0.5 * SR)
    starts = list(range(0, max(1, len(w) - win), hop)); E = []; rms = []
    for i in range(0, len(starts), 64):
        ch = np.stack([w[s:s + win] for s in starts[i:i + 64]])
        rms += list(np.sqrt((ch ** 2).mean(1)))
        with torch.no_grad(): E.append(enc.encode_batch(torch.from_numpy(ch)).squeeze(1).numpy())
        if i % 1280 == 0: log(f"embeddings {i}/{len(starts)}")
    np.savez(f"{D}/win.npz", E=np.concatenate(E), t=np.array(starts) / SR + 0.75, rms=np.array(rms))


# ------------------------------------------------------------------ text labels (auto cues + Claude's review.json)
def text_labels(D, segs):
    rv = json.load(open(f"{D}/review.json")) if os.path.exists(f"{D}/review.json") else {}
    L = {}
    prev = ""
    for x in segs:
        lab, st = cues.score(x["text"], prev); prev = x["text"]
        L[x["id"]] = dict(label=lab, strength=st, why="keyword cues", reviewed=False)
    for k, v in rv.get("labels", {}).items():
        i = int(k); lab, why = (v if isinstance(v, list) else [v, ""])
        L[i] = dict(label=lab, strength=0.9, why=why or "Claude review", reviewed=True)
    return L, rv


# ------------------------------------------------------------------ voice profiles
def profiles(D, segs, L):
    from sklearn.cluster import KMeans
    z = np.load(f"{D}/win.npz"); E, t, rms = z["E"], z["t"], z["rms"]
    E = E / np.linalg.norm(E, axis=1, keepdims=True)
    db = 20 * np.log10(rms + 1e-9); sp = db > np.percentile(db, 35)
    inside = lambda s, e: np.where((t - 0.6 >= s) & (t + 0.6 <= e) & sp)[0]
    anchors = {"Coach": [], "Customer": []}
    for x in segs:
        l = L[x["id"]]
        if l["label"] in anchors and l["strength"] >= 0.3: anchors[l["label"]] += list(inside(x["start"], x["end"]))
    cen = lambda idx: (lambda m: m / np.linalg.norm(m))(E[idx].mean(0))
    prof = []  # (name, role, centroid)
    for role in ("Coach", "Customer"):
        idx = np.array(anchors[role])
        if len(idx) < 10: continue
        km = KMeans(2, n_init=10, random_state=0).fit(E[idx]); c = [cen(idx[km.labels_ == k]) for k in (0, 1)]
        n = np.bincount(km.labels_); big, small = int(n.argmax()), int(n.argmin())
        sim = float(c[0] @ c[1])
        log(f"{role} anchors {len(idx)} windows; sub-voices sizes {n.tolist()} similarity {sim:.2f}")
        if sim < 0.5 and n[small] >= max(30, 0.08 * len(idx)):
            prof.append((role, role, c[big]))
            prof.append(("Coach 2" if role == "Coach" else "Other person", "Coach" if role == "Coach" else "Other", c[small]))
        elif sim >= 0.75:
            prof.append((role, role, c[big])); prof.append((role, role, c[small]))  # same voice, two mic positions
        else:
            prof.append((role, role, cen(idx)))  # in-between: a blurred sub-profile would steal the other role's windows
    P = np.stack([p[2] for p in prof]); names = [p[0] for p in prof]
    allidx = np.concatenate([inside(x["start"], x["end"]) for x in segs] or [np.array([], int)])
    for _ in range(3):  # refine on confident windows inside lines
        S = E @ P.T; a = S.argmax(1); top = np.sort(S, 1); mg = top[:, -1] - top[:, -2]
        newP = []
        for k in range(len(P)):
            sel = [i for i in allidx if a[i] == k and mg[i] > 0.05]
            newP.append(cen(sel) if len(sel) >= 10 else P[k])
        P = np.stack(newP)
    # collapse profiles to voices
    voices = list(dict.fromkeys(names)); S = E @ P.T
    SV = np.stack([S[:, [i for i, n in enumerate(names) if n == v]].max(1) for v in voices], 1)
    np.savez(f"{D}/scores.npz", S=SV, t=t, sp=sp, db=db, P=P)
    json.dump(dict(voices=voices, profile_names=names, profile_cos=np.round(P @ P.T, 2).tolist()), open(f"{D}/voices.json", "w"))
    log("voices:", voices, "profile similarity:", np.round(P @ P.T, 2).tolist())
    return voices


# ------------------------------------------------------------------ per-line judgement
def judge_lines(D, segs, L, rv, voices):
    z = np.load(f"{D}/scores.npz"); S, t, sp, db = z["S"], z["t"], z["sp"], z["db"]
    a = S.argmax(1); srt = np.sort(S, 1); mg = srt[:, -1] - srt[:, -2]
    garbled = set(rv.get("garbled", [])); keepcheck = set(rv.get("keep_check", [])); mixed_notes = {int(k): v for k, v in rv.get("mixed", {}).items()}
    role_of = lambda v: "Customer" if v == "Customer" else ("Other" if v == "Other person" else "Coach")
    rows = []
    for x in segs:
        i, s, e = x["id"], x["start"], x["end"]
        idx = np.where((t >= s + 0.25) & (t <= e - 0.25) & sp)[0]
        if len(idx) == 0: idx = np.where((np.abs(t - (s + e) / 2) <= 0.75) & (db > -50))[0]
        tl = L[i]["label"]; why = L[i]["why"]
        if i in mixed_notes: tl, why = "Mixed", mixed_notes[i]
        changes = []; chg_times = []
        if len(idx) == 0:
            al, ac = "No speech energy", 0
        else:
            w = np.bincount(a[idx], weights=0.02 + mg[idx], minlength=len(voices)); k = int(w.argmax())
            share = (a[idx] == k).mean(); m = mg[idx][a[idx] == k].mean()
            ac = round(100 * share * min(1, 0.55 + m * 3) * (1 if e - s >= 1.5 else 0.75)); al = voices[k]
            j = 0; seq = a[idx]
            while j < len(seq):
                r = j
                while r + 1 < len(seq) and seq[r + 1] == seq[j] and idx[r + 1] == idx[r] + 1: r += 1
                if seq[j] != k and r - j + 1 >= 2 and mg[idx[j:r + 1]].mean() > 0.04:
                    cs, ce = t[idx[j]] - 0.5, t[idx[r]] + 0.5
                    changes.append(f"{voices[seq[j]]} ~{fmt(cs)}–{fmt(ce)}")
                    chg_times.append((cs, ce, voices[seq[j]], float(mg[idx[j:r + 1]].mean())))
                j = r + 1
        arole = role_of(al) if al != "No speech energy" else None
        agree = None
        if tl == "Mixed":
            final = "Mixed – needs split"
        elif tl in ("Coach", "Customer", "Other staff"):
            tr = "Coach" if tl == "Other staff" else tl
            if arole == tr:
                final = al + (" (to colleague?)" if tl == "Other staff" else ""); agree = True
            elif arole and ac >= 55 and e - s >= 1.2 and i not in keepcheck:
                final = al + " (voice overrides text)"; agree = "override"
            elif arole is None or (not L[i]["reviewed"] and L[i]["strength"] < 0.3):
                final = (al + " (voice only)") if arole else tl; agree = None
            else:
                final = f"CHECK: text={tl} / voice={al}"; agree = False
        else:  # Unclear / Other
            final = (al + " (voice only)") if arole else (tl or "Unclear")
        if agree == "override": conf = min(75, round(0.3 * ac + 45))
        elif agree is True: conf = min(97, round(0.5 * ac + 50 * (1 if L[i]["reviewed"] or L[i]["strength"] >= 0.3 else 0.8)))
        elif agree is None: conf = min(60, ac) if tl == "Mixed" else min(70, round(0.6 * ac + 10))
        else: conf = max(10, round(40 - 0.3 * ac))
        nw = len(x["text"].split())
        tc = 50 if i in garbled else (70 if nw <= 2 else 85)
        rows.append(dict(id=i, start=s, end=e, text=x["text"], src_label=x.get("src_label"), text_label=tl, text_reason=why,
                         reviewed=L[i]["reviewed"], audio_label=al, audio_conf=ac, final=final, speaker_conf=conf, text_conf=tc,
                         changes="; ".join(changes), chg=chg_times))
    json.dump(rows, open(f"{D}/rows.json", "w"), ensure_ascii=False)
    # speech with no transcript line
    cov = np.zeros(len(t), bool)
    for x in segs: cov |= (t >= x["start"] - 0.75) & (t <= x["end"] + 0.75)
    loud = np.where(sp & (db > np.percentile(db, 55)) & ~cov)[0]; runs = []
    for i in loud:
        if runs and i - runs[-1][1] <= 2: runs[-1][1] = i
        else: runs.append([i, i])
    gaps = [dict(s=float(t[s] - 0.75), e=float(t[e] + 0.75), voice=voices[int(np.bincount(a[s:e + 1][sp[s:e + 1]], minlength=len(voices)).argmax())])
            for s, e in runs if t[e] - t[s] + 1.5 >= 2.0]
    json.dump(gaps, open(f"{D}/gaps.json", "w"))
    return rows, gaps


# ------------------------------------------------------------------ overlap candidates + separation
def candidates(D):
    if os.path.exists(f"{D}/regions.json"): return json.load(open(f"{D}/regions.json"))
    z = np.load(f"{D}/scores.npz"); S, t, sp, db, P = z["S"], z["t"], z["sp"], z["db"], z["P"]
    E = np.load(f"{D}/win.npz")["E"]; E = E / np.linalg.norm(E, axis=1, keepdims=True)
    single = (E @ P.T).max(1); best = np.zeros(len(E))
    for i in range(len(P)):
        for j in range(i + 1, len(P)):
            Q, _ = np.linalg.qr(P[[i, j]].T); best = np.maximum(best, np.linalg.norm(E @ Q, axis=1))
    mix = best - single; np.save(f"{D}/mixgain.npy", mix)
    a = S.argmax(1); cand = list(t[sp & (mix > np.percentile(mix[sp], 90)) & (db > np.percentile(db, 50))])
    cand += [(t[i] + t[i - 1]) / 2 for i in range(1, len(t)) if sp[i] and sp[i - 1] and a[i] != a[i - 1]]
    regs = []
    for c in sorted(cand):
        s, e = c - 1.5, c + 1.5
        if regs and s <= regs[-1][1]: regs[-1][1] = max(regs[-1][1], e)
        else: regs.append([s, e])
    dur = len(load_audio(D)) / SR
    regs = [[max(0, s), min(e, dur)] for s, e in regs]
    json.dump(regs, open(f"{D}/regions.json", "w"))
    log(len(regs), "candidate regions,", round(sum(e - s for s, e in regs)), "s of audio to separate")
    return regs


def _sep_worker(args):
    D, regs, part = args
    import torch, soundfile as sf
    from speechbrain.inference.separation import SepformerSeparation
    from speechbrain.inference.speaker import EncoderClassifier
    torch.set_num_threads(2)
    sep = SepformerSeparation.from_hparams("speechbrain/sepformer-whamr16k", savedir=f"{MODELS}/sepformer16k")
    enc = EncoderClassifier.from_hparams("speechbrain/spkrec-ecapa-voxceleb", savedir=f"{MODELS}/ecapa")
    P = np.load(f"{D}/scores.npz")["P"]; fr = int(0.1 * SR)
    outp = f"{D}/sep_{part}.jsonl"; done = {json.loads(l)["s"] for l in open(outp)} if os.path.exists(outp) else set()
    with open(outp, "a") as out:
        for s, e in regs:
            if s in done: continue
            w, _ = sf.read(f"{D}/a16.wav", dtype="float32", start=int(s * SR), frames=int((e - s) * SR))
            with torch.no_grad(): o = sep.separate_batch(torch.from_numpy(w)[None])[0].numpy().T
            n = o.shape[1] // fr
            en = [[10 * np.log10((src[i * fr:(i + 1) * fr] ** 2).mean() + 1e-10) for i in range(n)] for src in o]
            mix = [10 * np.log10((w[i * fr:(i + 1) * fr] ** 2).mean() + 1e-10) for i in range(n)]
            out.write(json.dumps(dict(s=s, e=e, en=np.round(en, 1).tolist(), mix=np.round(mix, 1).tolist())) + "\n"); out.flush()
    return part


def separate(D, regs, workers=2):
    from multiprocessing import Pool
    jobs = [(D, regs[p::workers], p) for p in range(workers)]
    with Pool(workers) as pool: pool.map(_sep_worker, jobs)


REL = 10.0  # dB: both separated voices within this of each other = overlap (calibrated on call 1 controls)


def overlap_runs(r):
    en = np.array(r["en"]); mix = np.array(r["mix"]); weak, strong = en.min(0), en.max(0)
    both = (mix > -45) & (weak > strong - REL) & (weak > mix - 14); out = []; j = 0
    while j < len(both):
        if both[j]:
            k = j
            while k + 1 < len(both) and both[k + 1]: k += 1
            if k - j + 1 >= 3: out.append((r["s"] + j * 0.1, r["s"] + (k + 1) * 0.1, float((weak[j:k + 1] - strong[j:k + 1]).mean())))
            j = k + 1
        else: j += 1
    return out


def episodes(D, rows):
    recs = [json.loads(l) for f in sorted(glob.glob(f"{D}/sep_*.jsonl")) for l in open(f)]
    runs = sorted([o for r in recs for o in overlap_runs(r)])
    z = np.load(f"{D}/scores.npz"); t, sp = z["t"], z["sp"]; a = z["S"].argmax(1)
    voices = json.load(open(f"{D}/voices.json"))["voices"]
    def spk(r):
        f = r["final"]
        if f.startswith(("Mixed", "CHECK")): return None
        return next((v for v in sorted(voices, key=len, reverse=True) if f.startswith(v)), None)
    eps = []
    for s, e, g in runs:
        if eps and s - eps[-1]["e"] <= 0.6: eps[-1]["e"] = e; eps[-1]["parts"].append((s, e, g))
        else: eps.append(dict(s=s, e=e, parts=[(s, e, g)]))
    for ep in eps:
        d = sum(p[1] - p[0] for p in ep["parts"]); g = float(np.mean([p[2] for p in ep["parts"]]))
        lines = [r for r in rows if r["start"] - 0.3 <= ep["e"] and r["end"] + 0.3 >= ep["s"]]
        flagged = any(r["final"].startswith(("Mixed", "CHECK")) or r["changes"] for r in lines)
        near = (np.abs(t - (ep["s"] + ep["e"]) / 2) <= 1.0) & sp; vc = near.any() and len(set(a[near])) > 1
        named = {spk(r) for r in lines} - {None}
        local = [voices[k] for k in a[near]] if near.any() else []
        cv = [v for v in local if v.startswith("Coach")]; staff = max(set(cv), key=cv.count) if cv else "Coach"
        if len(named) >= 2: pair = " + ".join(sorted(named))
        elif len(named) == 1:
            x = named.pop(); pair = f"{x} + {'Customer' if x != 'Customer' else staff}" + ("" if flagged else " (2nd voice inferred)")
        else: pair = f"{staff} + Customer"
        ep.update(dur=round(d, 2), gap=round(g, 1), lines=[r["id"] for r in lines], pair=pair, corroborated=bool(flagged or vc),
                  conf=int(min(92, 45 + min(25, d * 20) + min(10, (g + 8) * 1.5) + (10 if flagged else 0) + (5 if vc else 0))))
        ep.pop("parts")
    json.dump(eps, open(f"{D}/episodes.json", "w"))
    return eps


# ------------------------------------------------------------------ report
def actions_for(r, eps):
    acts = []  # (action, break-confidence)
    lab = r["final"]
    if lab.startswith("Mixed"):
        if r["chg"]:
            for cs, ce, v, m in r["chg"]:
                acts.append((f"Split: {v} speaks {fmt(cs)}–{fmt(ce)} inside this line", int(min(85, 45 + m * 250))))
        else:
            acts.append((f"Split: 2 speakers ({r['text_reason']}); boundary not found by voice, find it by ear", 55))
    elif lab.startswith("CHECK"):
        acts.append(("Listen: decide the speaker (text and voice disagree)", 100 - r["speaker_conf"]))
    else:
        spk = lab.split(" (")[0]
        if r["src_label"] and r["src_label"] != ("Customer" if spk == "Customer" else "Coach" if spk.startswith("Coach") else spk):
            acts.append((f"Relabel: transcript says {r['src_label']}, should be {spk}", r["speaker_conf"]))
        elif not r["src_label"]:
            acts.append((f"Label: {spk}", r["speaker_conf"]))
        for cs, ce, v, m in r["chg"]:
            acts.append((f"Possible split: {v} heard {fmt(cs)}–{fmt(ce)}", int(min(75, 35 + m * 250))))
    for o in eps:
        if r["id"] in o["lines"]:
            acts.append((f"Overlap {fmt(o['s'])}–{fmt(o['e'])} ({o['pair']}): split out / mark overlapped speech", o["conf"]))
    if r["text_conf"] <= 50: acts.append(("Re-transcribe: words look wrong or garbled", 100 - r["text_conf"]))
    return acts


def report(D, rows, gaps, eps, name):
    from openpyxl import Workbook
    from openpyxl.styles import PatternFill, Font, Alignment
    from openpyxl.utils import get_column_letter
    voices = json.load(open(f"{D}/voices.json"))
    F = lambda c: PatternFill("solid", fgColor=c)
    red, yel, org, grn, blu = F("F8CBAD"), F("FFE699"), F("F4B183"), F("E2EFDA"), F("DDEBF7")
    wb = Workbook(); ws = wb.active; ws.title = "Lines"
    has_src = any(r["src_label"] for r in rows)
    hdr = ["#", "Start", "End", "Dur (s)", "Transcript text", "Transcript label", "Suggested speaker", "Speaker conf %", "Text conf %",
           "Voice says", "Voice conf %", "Text says", "Why (text)", "Overlap?", "Overlap timestamps (pair, conf)",
           "Speaker change inside line", "Action (what to fix)", "Break conf %"]
    ws.append(hdr); allacts = []
    for r in rows:
        hits = [o for o in eps if r["id"] in o["lines"]]
        acts = actions_for(r, eps)
        fix = [a for a in acts if not a[0].startswith("Label:")]
        for a in fix: allacts.append((r["start"], r["id"], a[0], a[1], r["text"]))
        ws.append([r["id"], fmt(r["start"]), fmt(r["end"]), round(r["end"] - r["start"], 2), r["text"], r["src_label"] or "(none)",
                   r["final"], r["speaker_conf"], r["text_conf"], r["audio_label"], r["audio_conf"], r["text_label"], r["text_reason"],
                   "Yes" if hits else "No", "; ".join(f"{fmt(o['s'])}–{fmt(o['e'])} ({o['pair']}, {o['conf']}%)" for o in hits),
                   r["changes"], "\n".join(a[0] for a in acts), max([a[1] for a in fix], default=None)])
        n = ws.max_row
        ws.cell(n, 8).fill = red if r["speaker_conf"] < 50 else yel if r["speaker_conf"] < 70 else grn
        ws.cell(n, 9).fill = red if r["text_conf"] <= 50 else yel if r["text_conf"] < 80 else grn
        if hits: ws.cell(n, 14).fill = org; ws.cell(n, 15).fill = org
        if r["changes"]: ws.cell(n, 16).fill = yel
        f = r["final"]; ws.cell(n, 7).fill = red if f.startswith("CHECK") else yel if f.startswith("Mixed") else blu if f.startswith("Coach 2") or f.startswith("Other") else grn
        if fix: ws.cell(n, 17).fill = yel
    for gp in gaps:
        allacts.append((gp["s"], "-", f"Add missing line {fmt(gp['s'])}–{fmt(gp['e'])}: speech ({gp['voice']}) with no transcript", 60, ""))
    widths = [5, 9, 9, 7, 60, 11, 28, 8, 8, 20, 8, 10, 34, 8, 40, 34, 46, 8]
    for i, w in enumerate(widths, 1): ws.column_dimensions[get_column_letter(i)].width = w
    for row in ws.iter_rows():
        for c in row: c.alignment = Alignment(wrap_text=True, vertical="top")
    for c in ws[1]: c.font = Font(bold=True)
    ws.freeze_panes = "E2"; ws.auto_filter.ref = ws.dimensions
    # Actions sheet
    wa = wb.create_sheet("Fix list", 0)
    wa.append(["Time", "Line #", "What to fix", "Break conf %", "Line text"])
    for s, i, a, c, txt in sorted(allacts, key=lambda x: x[0]):
        wa.append([fmt(s), i, a, c, txt[:120]])
        wa.cell(wa.max_row, 4).fill = grn if c >= 70 else yel if c >= 50 else red
    for i, w in enumerate([9, 7, 70, 9, 80], 1): wa.column_dimensions[get_column_letter(i)].width = w
    for c in wa[1]: c.font = Font(bold=True)
    wa.freeze_panes = "A2"; wa.auto_filter.ref = wa.dimensions
    # Overlaps
    w2 = wb.create_sheet("Overlaps")
    w2.append(["Start", "End", "Overlapped speech (s)", "Who overlaps", "Overlap conf %", "Lines", "Text of those lines", "2nd voice vs 1st (dB)", "Also flagged by text/voice?"])
    for o in eps:
        txt = " || ".join(f"[{r['id']}] {r['text'][:80]}" for r in rows if r["id"] in o["lines"])
        w2.append([fmt(o["s"]), fmt(o["e"]), o["dur"], o["pair"], o["conf"], ", ".join(map(str, o["lines"])) or "(between lines)", txt, o["gap"], "Yes" if o["corroborated"] else "No"])
        w2.cell(w2.max_row, 5).fill = grn if o["conf"] >= 70 else yel if o["conf"] >= 50 else red
    for i, w in enumerate([9, 9, 9, 26, 9, 14, 90, 10, 10], 1): w2.column_dimensions[get_column_letter(i)].width = w
    for c in w2[1]: c.font = Font(bold=True)
    w2.freeze_panes = "A2"; w2.auto_filter.ref = w2.dimensions
    # Untranscribed
    w3 = wb.create_sheet("Untranscribed speech"); w3.append(["Start", "End", "Dur (s)", "Voice heard"])
    for g in gaps: w3.append([fmt(g["s"]), fmt(g["e"]), round(g["e"] - g["s"], 1), g["voice"]])
    for c in w3[1]: c.font = Font(bold=True)
    # Summary
    import collections
    w4 = wb.create_sheet("Summary", 1)
    cnt = collections.Counter(r["final"].split(" (")[0].split(":")[0] for r in rows)
    sc = [r["speaker_conf"] for r in rows]
    lines = [f"Call: {name}", f"Transcript lines: {len(rows)}   Duration: {fmt(rows[-1]['end'])}",
             f"Speaker labels in the transcript: {'yes' if has_src else 'none (every label here is new)'}",
             f"Voices found: {', '.join(voices['voices'])}", "",
             "Suggested speaker counts: " + ", ".join(f"{k} {v}" for k, v in cnt.most_common()),
             f"Speaker confidence: >=70%: {sum(c >= 70 for c in sc)}   50-69%: {sum(50 <= c < 70 for c in sc)}   <50%: {sum(c < 50 for c in sc)}",
             f"Lines to split (Mixed): {sum(r['final'].startswith('Mixed') for r in rows)}   CHECK by ear: {sum(r['final'].startswith('CHECK') for r in rows)}",
             f"Lines with a speaker change heard inside: {sum(bool(r['changes']) for r in rows)}",
             f"Overlap episodes: {len(eps)} ({sum(o['conf'] >= 70 for o in eps)} high, {sum(50 <= o['conf'] < 70 for o in eps)} medium), {round(sum(o['dur'] for o in eps), 1)} s overlapped speech",
             f"Overlaps on lines already flagged by text/voice: {sum(o['corroborated'] for o in eps)}/{len(eps)}",
             f"Garbled lines to re-transcribe: {sum(r['text_conf'] <= 50 for r in rows)}   Untranscribed speech stretches: {len(gaps)}",
             f"Lines reviewed by Claude: {sum(r['reviewed'] for r in rows)}/{len(rows)}", "",
             "Fix list sheet = every change to make, in time order, with how confident the break is.",
             "", "HOW TO READ"] + open(os.path.join(HERE, "HOW_TO_READ.txt")).read().splitlines()
    for l in lines: w4.append([l])
    w4.column_dimensions["A"].width = 140
    out = f"{D}/{name}_speaker_review.xlsx"; wb.save(out); log("saved", out); return out


# ------------------------------------------------------------------ main
def main():
    ap = argparse.ArgumentParser(); ap.add_argument("call_dir"); ap.add_argument("--audio"); ap.add_argument("--transcript")
    ap.add_argument("--workers", type=int, default=2); ap.add_argument("--until", choices=["text", "lines", "all"], default="all")
    A = ap.parse_args(); D = os.path.abspath(A.call_dir)
    segs = prep(D, A.audio, A.transcript)
    name = json.load(open(f"{D}/meta.json"))["name"]
    L, rv = text_labels(D, segs)
    if A.until == "text": return
    embed(D)
    voices = profiles(D, segs, L)
    rows, gaps = judge_lines(D, segs, L, rv, voices)
    if A.until == "lines": log("lines judged; stopping before overlap detection"); return
    regs = candidates(D); separate(D, regs, A.workers)
    eps = episodes(D, rows)
    report(D, rows, gaps, eps, name)


if __name__ == "__main__":
    main()
