# Traya Presale Auto-QA dashboard

A dashboard that audits Traya in-store (offline presale) consultations. It reads a consultation transcript in Hindi, Marathi, English or a mix, fills Traya's **FINAL In-Store Auto-QA Framework (14 Dec)** with Claude, scores the visit on the **revised BAU forms** (out of 100), compares the result with the manual auditor's answers and runs a feedback loop that shows what was leaking and which condition was fixed.

It runs as a Claude artifact (a page on claude.ai) and uses Claude, a small database, and the viewer's Google Sheets connection.

## What it does

0. **Menu:** Overview (guided workflow), 1 · Upload transcripts, 3 · Manual comparison, 4 · Feedback review, as in traya-luna. Rubrics are filled from 1 · Upload transcripts (Fill the rubric for all uploaded, or Fill rubric / Re-fill on each call); the Reports, Audit setup and Filled rubric pages stay reachable from inside the app.
1. **Pipeline:** upload transcripts or whole folders; nothing is filled until you choose: the new calls are ticked, and you fill all uploaded calls or only the ticked ones. Uploading a transcript for a call that is already saved starts that call afresh (new transcript, old audit cleared, rubric filled again); earlier results stay in the reports and the Auto QA audits sheet, and the manual auditor's verdicts stay attached (LeadVision `.json`, `.txt`, `.srt`, `.vtt`, `.csv`, `.docx`). Each file becomes a call. Manual audits (`.xlsx`) with the same file name are attached to their call.
2. **Fill the rubric:** Claude fills all 99 framework checks for the call's route (Route 1, 2 or 3). Each audit is sent as two requests that run side by side; checks Claude leaves out are asked for again.
3. **Audit score:** each check is linked to a line of the BAU form for the route (*Presales new cx Consultation* for Route 1, *Repeat Cx visit in store* for Routes 2–3). Each form part is Pass, Fail, Critical Fail or NA; Fail and Critical Fail lose the part's marks. Checks that are not on the form are audited but not shown.
4. **Feedback review (one call):** pick one call. The top row shows Agreement now, Critical checks, Call facts agree, Recall, Specificity and Still disagree; below it, Claude compares it with the manual auditor and shows **every** parameter that differs on screen, sorted by a confidence percentage (how likely the manual auditor's answer is right). Each card shows auto → manual, the conversation line with its timestamp, why the manual answer should stand, and **Accept / Reject / Not sure**. Accept saves the proposed condition as a human-approved calibration rule (it goes into the prompt); un-accepting rejects it. Reject and Not sure change nothing. The framework is never edited.
5. **Auto QA audits sheet:** each newly filled rubric adds one row to the Google Sheet *Traya Presales – Auto QA audits*, in the same layout as the manual QA sheet (*Presales In-Store - Parameter wise*): Date, Call ID (case ID), Call duration, QA Name = Auto QA, Route, then an **Auto QA Status | Manual QA Status** pair per parameter. The Auto column is filled; the Manual column is left for the auditor. Re-audits inside the feedback loop do not add rows. No PDFs are made.
6. **Compare:** after the transcripts are filled, upload the manual auditor's sheet on 1 · Upload transcripts and click **Compare**. It opens 3 · Manual comparison with the matching Case IDs already compared (matches green, differences red) and three buttons: **Download Excel**, **Google Sheet** (a new combined sheet) and **Feedback review**. Other sheets can still be loaded under *Load a sheet*.
7. **Reports:** shows the *Traya Presales – Auto QA audits* sheet read live, and keeps every filled rubric as a report inside the dashboard. Transcripts stay with their call, so a manual check or feedback loop can run on it later.

## How the prompt is put together

`app/prompt.txt` is the template sent for every audit. The dashboard fills its placeholders: `{{TRANSCRIPT}}`, the CRM call variables, the edge cases, and `{{CALIBRATION_RULES}}`, which receives every human-approved calibration rule with status Adopted, Provisional or Conflict, one per line, in the form shown in `calibration/calibration_rules_block.txt`. Calibration rules take precedence over the 14 Dec rulings, the edge cases and the framework (see `<precedence>` in the prompt).

`calibration/calibration_rules.json` is an export of the rules in the dashboard database at the time of the commit. CAL-004 to CAL-007 are marked *Provisional* with the flag QA_CONFIRM: they follow the manual auditors' practice where it is looser than the framework text and need QA sign-off.

## Running it on your computer with GPT (OpenRouter)

The same page can run outside claude.ai, with audits filled by `openai/gpt-5.6-luna` through OpenRouter. Start the server from the repository root with your OpenRouter key:

```bash
OPENROUTER_API_KEY=your_key python3 server.py
```

On Windows PowerShell, run `$env:OPENROUTER_API_KEY="your_key"` and then `python server.py`. Open `http://127.0.0.1:8000/`.

- `server.py` serves `app/index.html` and loads `local/claude-shim.js` in front of it, which stands in for the claude.ai runtime. The key stays on the server.
- Audits go to `OPENROUTER_MODEL` (default `openai/gpt-5.6-luna`). `OPENROUTER_MAX_TOKENS` defaults to 16000.
- Calls, rules and reports are saved as JSON files in `data/` (set `TRAYA_DATA_DIR` to move it). They are not shared with the claude.ai version or your team, and `data/` is gitignored because it holds customer data.
- The Google Sheets parts (Auto QA audits sheet, reading a sheet live) need claude.ai connectors and are hidden locally. Upload the manual audit as `.xlsx` instead.
- Progress messages in the page still say "Claude"; the footer shows the model actually used.

The claude.ai artifact itself still uses Claude: artifacts can only call Claude.

## Repository layout

| Path | What it is |
|---|---|
| `app/index.html` | The page that is published (built from `src/`) |
| `app/prompt.txt` | The audit prompt, P-v5 (built by `build/build_prompt.py`) |
| `app/rubric.json` | The framework rows, CRM fields, rulings, edge cases and the two BAU forms with each line's linked checks (built by `build/build_prompt.py`) |
| `src/head.html` | Page head and base styles |
| `src/extra.css` | Additional styles |
| `src/body.html` | Page layout |
| `src/app.js` | The application: pipeline, audit, scoring, comparison and loop, reports, Auto QA sheet rows, Auto vs manual sheet |
| `src/transcript-loader.js` | Reads transcript files (LeadVision JSON, subtitles, CSV, Word), detects the language, marks long silences |
| `src/assemble.py` | Builds `app/index.html` from `src/` |
| `server.py` | Runs the dashboard on your computer with GPT through OpenRouter |
| `local/claude-shim.js` | Stands in for the claude.ai runtime when run through `server.py` |
| `calibration/calibration_rules.json` | The calibration rules (CAL-xxx) from the dashboard database, with the leak each one fixes and its evidence |
| `calibration/calibration_rules_block.txt` | The same rules exactly as they are inserted into `{{CALIBRATION_RULES}}` |
| `build/build_prompt.py` | Builds `app/prompt.txt` and `app/rubric.json` from the framework and the BAU forms |
| `build/base_prompt_v4.txt` | Earlier prompt whose language-handling and product-reference blocks are reused |
| `archive/speaker-pass/` | The speaker-labelling step (receptionist / customer per line, with training), removed from the pipeline for now |

## Building

```bash
python3 src/assemble.py
```

```bash
python3 -I build/build_prompt.py "<FINAL framework .xlsx>" app build/base_prompt_v4.txt "<revised BAU forms .xlsx>"
```

The framework and BAU form spreadsheets are Traya's internal documents and are not in this repository. Both scripts reproduce the published files exactly.

## Not in this repository

No transcripts, manual audits or other customer data are stored here: they contain customers' health details. Keep test transcripts outside the repository.
