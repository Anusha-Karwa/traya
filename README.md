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

## Repository layout

| Path | What it is |
|---|---|
| `app/index.html` | The page that is published (built from `src/`) |
| `app/prompt.txt` | The audit prompt, P-v6 (built by `build/build_prompt.py`) |
| `framework/Traya_FINAL_In-Store_Auto-QA_Framework_14_Dec.xlsx` | The framework the prompt and rubric are built from: the 14 Dec framework with the 17 Dec (QA call) and 18 Dec (gap register) rulings, the general scoring principles and the change log |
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
python3 -I build/build_prompt.py framework/Traya_FINAL_In-Store_Auto-QA_Framework_14_Dec.xlsx app build/base_prompt_v4.txt "<revised BAU forms .xlsx>"
```

The framework spreadsheet is in `framework/`; the revised BAU forms spreadsheet is not in this repository. Both scripts reproduce the published files exactly.

## Not in this repository

No transcripts, manual audits or other customer data are stored here: they contain customers' health details. Keep test transcripts outside the repository.

## Framework update (19 Dec): P-v6

The rubric and prompt were rebuilt from the updated framework file. What changed:
- **Dated rulings in the rows:** 11 rows carry QA rulings from the 17 Dec call, and 9 rows carry gap-register rulings approved on 18 Dec. They appear in the prompt as `RULING` lines and override the 14 Dec rulings where they conflict. For example, the 20 lakh / 93% trust line is no longer a Critical fail. Other changes: shedding and the AYUSH statement can now be a standard fail, an order placed without a referral pitch is Critical, and Closing is scored on two points only.
- **General scoring principles (17 Dec)** are added to *How to read* and as rule G15. A point that may have been off-recording defaults to NA. A row with several required elements fails if any one element is missing.
- **Rows 8.9 Repetition, 8.10 POIs / Customer Engagement and 8.11 Overcomplication** are excluded from the tool-vs-manual comparison (18 Dec). They show as *Excluded* in the comparison sheet and are left out of the feedback review.
- **Framework id PF3:** rubrics filled on the old framework are marked "Filled with the old rubric: fill it again". Calibration rules drafted on the old framework stay listed.
