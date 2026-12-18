# Traya Presale Auto-QA dashboard

A dashboard that audits Traya in-store (offline presale) consultations. It reads a consultation transcript in Hindi, Marathi, English or a mix, fills Traya's **FINAL In-Store Auto-QA Framework (14 Dec)** with Claude, scores the visit on the **revised BAU forms** (out of 100), compares the result with the manual auditor's answers and runs a feedback loop that shows what was leaking and which condition was fixed.

It runs as a Claude artifact (a page on claude.ai) and uses Claude, a small database, and the viewer's Google Sheets connection.

## What it does

0. **Menu:** Overview (guided workflow), 1 · Upload transcripts, 3 · Manual comparison, 4 · Feedback review, as in traya-luna. Rubrics are filled from 1 · Upload transcripts (Fill the rubric for all uploaded, or Fill rubric / Re-fill on each call); the Reports, Audit setup and Filled rubric pages stay reachable from inside the app.
1. **Pipeline:** upload transcripts or whole folders; nothing is filled until you choose: the new calls are ticked, and you fill all uploaded calls or only the ticked ones. Uploading a transcript for a call that is already saved starts that call afresh (new transcript, old audit cleared, rubric filled again); earlier results stay in the reports and the Auto QA audits sheet, and the manual auditor's verdicts stay attached (LeadVision `.json`, `.txt`, `.srt`, `.vtt`, `.csv`, `.docx`). Each file becomes a call. Manual audits (`.xlsx`) with the same file name are attached to their call.
2. **Fill the rubric:** Claude fills all 99 framework checks for the call's route (Route 1, 2 or 3). Each audit is sent as two requests that run side by side; checks Claude leaves out are asked for again.
3. **Audit score:** each check is linked to a line of the BAU form for the route (*Presales new cx Consultation* for Route 1, *Repeat Cx visit in store* for Routes 2–3). Each form part is Pass, Fail, Critical Fail or NA; Fail and Critical Fail lose the part's marks. Checks that are not on the form are audited but not shown.
4. **Feedback review (one call):** the call's manual verdicts come from the manual QA sheet (matched by Case ID) and the call is compared as soon as it is opened; recall (true pass ÷ (true pass + false fail)) and specificity (true fail ÷ (true fail + false pass)) against the manual auditor. **Propose one feedback fix** diagnoses one mismatch at a time and shows what is breaking, the proposed condition, the evidence, the sources and a confidence score. Nothing changes until a person ticks "I verified this proposed fix is correct" and approves it; then the rule is saved as human-approved and one verification audit runs. Reject changes nothing. Only human-approved calibration rules go into the prompt; the framework is never edited. The feedback evidence log downloads as Excel or goes to a new Google Sheet.
5. **Auto QA audits sheet:** each newly filled rubric adds one row to the Google Sheet *Traya Presales – Auto QA audits*, in the same layout as the manual QA sheet (*Presales In-Store - Parameter wise*): Date, Call ID (case ID), Call duration, QA Name = Auto QA, Route, then an **Auto QA Status | Manual QA Status** pair per parameter. The Auto column is filled; the Manual column is left for the auditor. Re-audits inside the feedback loop do not add rows. No PDFs are made.
6. **Auto vs manual sheet:** two boxes: (1) the manual auditor's Google Sheet (or `.xlsx`) and (2) the auto QA audits Google Sheet (pre-filled with *Traya Presales – Auto QA audits*; leave it empty to use the dashboard's saved audits). Rows are matched by Case ID and shown side by side, matches in green and differences in red. **Make the combined Google Sheet** creates a new sheet with Auto QA Status | Manual QA Status per parameter, coloured the same way, plus a match count and a list of differences per call. Reading the manual sheet also stores each call's manual verdicts for the feedback loop.
7. **Reports:** shows the *Traya Presales – Auto QA audits* sheet read live, and keeps every filled rubric as a report inside the dashboard. Transcripts stay with their call, so a manual check or feedback loop can run on it later.

## How the prompt is put together

`app/prompt.txt` is the template sent for every audit. The dashboard fills its placeholders: `{{TRANSCRIPT}}`, the CRM call variables, the edge cases, and `{{CALIBRATION_RULES}}`, which receives every human-approved calibration rule with status Adopted, Provisional or Conflict, one per line, in the form shown in `calibration/calibration_rules_block.txt`. Calibration rules take precedence over the 14 Dec rulings, the edge cases and the framework (see `<precedence>` in the prompt).

`calibration/calibration_rules.json` is an export of the rules in the dashboard database at the time of the commit. CAL-004 to CAL-007 are marked *Provisional* with the flag QA_CONFIRM: they follow the manual auditors' practice where it is looser than the framework text and need QA sign-off.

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
