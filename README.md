# Traya Presale Auto-QA dashboard

A dashboard that audits Traya in-store (offline presale) consultations. It reads a consultation transcript in Hindi, Marathi, English or a mix, fills Traya's **FINAL In-Store Auto-QA Framework (14 Dec)** with GPT (`gpt-5.6-luna` through the OpenAI API), scores the visit on the **revised BAU forms** (out of 100), compares the result with the manual auditor's answers and runs a feedback loop that shows what was leaking and which condition was fixed.

It runs on your computer: a small Python server (`server.py`) serves the page, sends each audit to the OpenAI API and saves calls, rules and reports in a local `data/` folder. See *Running it* below. It no longer uses Claude or claude.ai.

## What it does

0. **Menu:** Overview (guided workflow), 1 · Upload transcripts, 3 · Manual comparison, 4 · Feedback review, as in traya-luna. Rubrics are filled from 1 · Upload transcripts (Fill the rubric for all uploaded, or Fill rubric / Re-fill on each call); the Reports, Audit setup and Filled rubric pages stay reachable from inside the app.
1. **Pipeline:** upload transcripts or whole folders; nothing is filled until you choose: the new calls are ticked, and you fill all uploaded calls or only the ticked ones. Uploading a transcript for a call that is already saved starts that call afresh (new transcript, old audit cleared, rubric filled again); earlier results stay in the reports and the Auto QA audits sheet, and the manual auditor's verdicts stay attached (LeadVision `.json`, `.txt`, `.srt`, `.vtt`, `.csv`, `.docx`). Each file becomes a call. Manual audits (`.xlsx`) with the same file name are attached to their call.
2. **Fill the rubric:** GPT fills all 99 framework checks for the call's route (Route 1, 2 or 3). Each audit is sent as two requests that run side by side; checks GPT leaves out are asked for again.
3. **Audit score:** each check is linked to a line of the BAU form for the route (*Presales new cx Consultation* for Route 1, *Repeat Cx visit in store* for Routes 2–3). Each form part is Pass, Fail, Critical Fail or NA; Fail and Critical Fail lose the part's marks. Checks that are not on the form are audited but not shown.
4. **Feedback review (one call):** pick one call. The top row shows Agreement now, Critical checks, Call facts agree, Recall, Specificity and Still disagree; below it, GPT compares it with the manual auditor and shows **every** parameter that differs on screen, sorted by a confidence percentage (how likely the manual auditor's answer is right). Each card shows auto → manual, the conversation line with its timestamp, why the manual answer should stand, and **Accept / Reject / Not sure**. Accept saves the proposed condition as a human-approved calibration rule (it goes into the prompt); un-accepting rejects it. Reject and Not sure change nothing. The framework is never edited.
5. **Auto QA audits sheet** (needs a Google Sheets connection, which the local version does not have yet): each newly filled rubric adds one row to the Google Sheet *Traya Presales – Auto QA audits*, in the same layout as the manual QA sheet (*Presales In-Store - Parameter wise*): Date, Call ID (case ID), Call duration, QA Name = Auto QA, Route, then an **Auto QA Status | Manual QA Status** pair per parameter. The Auto column is filled; the Manual column is left for the auditor. Re-audits inside the feedback loop do not add rows. No PDFs are made.
6. **Compare:** after the transcripts are filled, upload the manual auditor's sheet on 1 · Upload transcripts and click **Compare**. It opens 3 · Manual comparison with the matching Case IDs already compared (matches green, differences red) and three buttons: **Download Excel**, **Google Sheet** (a new combined sheet) and **Feedback review**. Other sheets can still be loaded under *Load a sheet*.
7. **Reports:** keeps every filled rubric as a report inside the dashboard. Transcripts stay with their call, so a manual check or feedback loop can run on it later.

## How the prompt is put together

`app/prompt.txt` is the template sent for every audit. The dashboard fills its placeholders: `{{TRANSCRIPT}}`, the CRM call variables, the edge cases, and `{{CALIBRATION_RULES}}`, which receives every human-approved calibration rule with status Adopted, Provisional or Conflict, one per line, in the form shown in `calibration/calibration_rules_block.txt`. Calibration rules take precedence over the 14 Dec rulings, the edge cases and the framework (see `<precedence>` in the prompt).

`calibration/calibration_rules.json` is an export of the rules in the dashboard database at the time of the commit. CAL-004 to CAL-007 are marked *Provisional* with the flag QA_CONFIRM: they follow the manual auditors' practice where it is looser than the framework text and need QA sign-off.

## Running it

Start the server from the repository root with your OpenAI API key:

```bash
OPENAI_API_KEY=your_key python3 server.py
```

On Windows PowerShell, run `$env:OPENAI_API_KEY="your_key"` and then `python server.py`. Open `http://127.0.0.1:8000/`.

- Audits go to `gpt-5.6-luna` with reasoning `medium` (`OPENAI_MODEL` and `OPENAI_REASONING` change them). The key is read from the environment, stays on the server and is never sent to the page. Never write the key into `server.py` or any other file here: this repository is public.
- To keep the key between Terminal sessions on a Mac, add `export OPENAI_API_KEY="your_key"` to `~/.zshrc`.
- `local/claude-shim.js` is loaded in front of `app/index.html` and provides the page's model calls, saving and downloads. (The page was first written as a claude.ai artifact; the shim lets that code run as it is.)
- Calls, rules and reports are saved as JSON files in `data/` (set `TRAYA_DATA_DIR` to move it). `data/` is gitignored because it holds customer data.
- Uploaded transcripts are filled straight away, a few at a time (Stop cancels). Each call is a separate GPT request with only its own transcript and CRM fields, the framework, and the human-approved calibration rules: no earlier audit or manual verdict goes in. **Download results (.xlsx)** on the Calls page gives one workbook for every filled call (Summary, Outcomes grid, Details with evidence).
- Calls stay in `data/` until you clear them, so a new upload is added to the earlier ones. To start a fresh set, press **Start a new batch…** on the Calls page: every call, report and comparison moves to `data/archive/<date>/` (nothing is deleted) and the list starts empty. Calibration rules and the framework stay.
- The Google Sheets features (the Auto QA audits sheet, reading a sheet live, the combined Google Sheet) are hidden. Upload the manual audit as `.xlsx` and use **Download Excel** instead.

## The framework comes from a Google Sheet

The framework is read from Traya's Google Sheet, so a change made in the sheet is used by the next audit without touching the code.

1. Share the sheet as **Anyone with the link → Viewer**.
2. Put its link in a file called `framework_sheet.txt` next to `server.py` (or in the `TRAYA_FRAMEWORK_SHEET` environment variable). The file is gitignored, so the link is not published with this repository.
3. Install the spreadsheet reader once: `python -m pip install openpyxl`.

When the server starts, and whenever the dashboard is reloaded (at most every 30 seconds), it downloads the sheet, builds `prompt.txt` and `rubric.json` from it with `build/build_prompt.py`, and serves those. The dashboard footer shows "framework: Google Sheet, fetched …". If the sheet cannot be read, the server keeps using the last copy it built (in `data/framework/`), or else the copy in `app/`, and the footer says why.

The sheet needs the tabs **FINAL In-Store Framework** (99 checks, same columns), **Rulings 14 Dec** and **How to read**.

The **scoring guide** for the model (how strict to be, NA first, when Critical is allowed) is placed at the top of every prompt, above the framework. It comes from a sheet tab called **Luna prompt** if the sheet has one (column A, one line per row), otherwise from `build/luna_prompt.txt`. The BAU forms that give the score out of 100 are kept in `build/bau_forms.json` and do not come from the sheet.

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
| `server.py` | Serves the dashboard and sends audits to GPT through the OpenAI API; saves data in `data/` |
| `local/claude-shim.js` | Gives the page its model calls (OpenAI API), saving and downloads |
| `calibration/calibration_rules.json` | The calibration rules (CAL-xxx) from the dashboard database, with the leak each one fixes and its evidence |
| `calibration/calibration_rules_block.txt` | The same rules exactly as they are inserted into `{{CALIBRATION_RULES}}` |
| `build/build_prompt.py` | Builds `app/prompt.txt` and `app/rubric.json` from the framework and the BAU forms |
| `build/luna_prompt.txt` | The scoring guide placed above the framework (used when the sheet has no *Luna prompt* tab) |
| `build/bau_forms.json` | The two revised BAU forms (items, criticality, weights), used for the score |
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
