# Traya In-Store Auto-QA: the audit prompt explained

*Prompt version P-v5 · built from the "FINAL In-Store Auto-QA Framework (14 Dec)" · document date 18 Dec 2026*

This document explains the prompt that the Presale Auto-QA dashboard uses to audit Traya's in-store (offline presale) consultations. It covers:
- what the prompt is for and how it is built;
- the rules it follows;
- what it returns;
- how it learns from the manual auditor without anyone editing the framework.

It is written for a reviewer who has not seen the code. The full prompt is in [`app/prompt.txt`](../app/prompt.txt) (about 144k characters). The machine-readable framework and BAU forms are in [`app/rubric.json`](../app/rubric.json).

---

## 1. The problem it solves

A Hair Coach's in-store consultation is recorded and transcribed. A manual QA auditor then listens to it and fills a checklist of about 60 parameters. The checklist has Pass, Fail and Critical Fail per parameter, and the visit is scored out of 100 on the BAU form. This is slow, so only a sample of visits gets audited.

The prompt lets Claude do the same audit **the way the manual auditor would**:
- It uses the same framework, the same route rules and the same criticality and weights.
- Every verdict carries a verbatim quote and a timestamp, so a human can check it in seconds.
- The dashboard then compares Claude's answers with the manual auditor's on the same calls. This shows where the two disagree, and lets a human approve fixes.

**Design principles**

| Principle | What it means in the prompt |
|---|---|
| Same standard as the manual auditor | The framework is pasted in full, row by row, with its own PASS / FAIL / NA conditions. Nothing is paraphrased or summarised. |
| Evidence or nothing | Every non-NA verdict quotes the transcript (≤25 words, with timestamp) or states "No mention found between mm:ss and mm:ss". |
| When in doubt, not a FAIL | Ambiguity goes to the status the evidence best supports, with Low confidence and a human-review flag. |
| Strict on facts, generous on wording | A paraphrase in Hindi, Marathi or English that carries the full meaning counts. Script lines are examples, not required words. |
| One behaviour scores once | The same mistake is not penalised on several rows (ruling 15). |
| The framework is never edited by the model | Learning happens only through separate, human-approved calibration rules. |
| Claude does not calculate the score | Claude gives row outcomes only. The dashboard calculates the BAU score in code, so the arithmetic is deterministic. |

---

## 2. How a call flows through the system

```
Transcript (.txt/.docx/.pdf/.json)          Manual auditor's sheet (.xlsx / Google Sheet)
        │                                                   │
        ▼                                                   │
 1 · Upload transcripts ── Fill rubric ──► Claude (AUDIT mode)  │
        │                                  99 row outcomes      │
        │                                  + 39 call facts      │
        ▼                                                   ▼
   Score on the BAU form (code)  ─────────► Compare (matched by Case ID)
                                                    │
                                  3 · Manual comparison table
                                  (Download Excel / Google Sheet)
                                                    │
                                  4 · Feedback review (one call)
                                  Claude reviews every mismatch → % confidence,
                                  conversation, why → human Accept / Reject / Not sure
                                                    │
                                  Accepted → human-approved calibration rule (CAL-###)
                                  → inserted into the prompt for future audits
```

- **Model:** the artifact runtime's highest ("complex") model tier, with no caching. No speed-for-accuracy trade-off is used.
- **Parallel requests:** to save time, one audit is sent as **two requests side by side**:
  - sections 1–4 plus the call facts;
  - sections 5–8 plus the objection and SOP rows.

  Both requests contain the full prompt and transcript, so neither half loses context. If Claude leaves a row out, the app asks for just that row again.

---

## 3. Anatomy of the prompt

The prompt is a single XML-tagged document. The sections below appear in this order.

### 3.1 `<role>`
Claude is Traya's Auto QA auditor for in-store consultations on all three routes:
- **Route 1:** offline first, new customer.
- **Route 2:** online first, first store visit.
- **Route 3:** repeat store visit.

Claude reads Hindi, Marathi, English or a mix natively, in Devanagari or Roman script. It never invents evidence.

### 3.2 Variable inputs (filled by the app per call)
| Block | Contents |
|---|---|
| `<run_control>` | Mode (AUDIT / COMPARE), prompt version, audit date, call ID, coach, store, language, visit duration |
| `<call_variables>` | 41 CRM / tablet variables from the framework's DATA INPUTS column (route, order placed, kits used, stage, root causes, kit contents, serum in kit, payment mode, etc.). Each is annotated with the rows it affects. A variable that is not supplied goes in as `UNKNOWN`, and Claude works it out from the transcript or returns **Needs CRM** on the row that depends on it. |
| `<calibration_rules>` | Human-approved CAL-### rules learned from earlier comparisons (see §7). Empty until a human approves one. |
| `<transcript>` | The full transcript |
| `<manual_audit>` | Only in COMPARE mode |

### 3.3 `<precedence>`: which source wins
1. Calibration rules (CAL-###), learned from the manual auditor and approved by a human.
2. The QA team's rulings of 14 Dec (`<rulings_14_dec>`).
3. The QA team's edge cases (`<edge_cases>`, editable in the dashboard).
4. The framework row itself. For **criticality and weight, the BAU form wins** over the script tags (ruling 1).
5. Product facts: the product master if supplied, otherwise the training lines in the rows, then `<product_science>`.

When Claude falls back to a lower source because a higher one is silent, it must say so.

### 3.4 `<rulings_14_dec>`: the QA team's final rulings
The prompt contains 17 rulings (R1–R17) plus one ruling of 15 Dec (Q1). The ones that change scoring most:

| Ruling | Effect |
|---|---|
| R1 Source of truth | The BAU form's criticality and weight win over the framework or script |
| R2 Both Route 1 flows live | Steps that belong only to the other Route 1 flow (full script vs shortened flow) are NA, never Fail |
| R4 No claims | Any spoken claim figure (customer counts, success %, money-back) is a **Critical** fail under Wrong Information |
| R5 Deflection | A Critical markdown that overrides other CX positives |
| R6 / R7 Route rules | Visited before but never bought → Route 3. Lapsed (3+ months) → Starting New → full hair test → Route 1 close |
| R8 Free consult | A supplement or result complaint without an offer of a free doctor consult = Critical, scored once under *Follow the Correct SOP* |
| R9 Shedding | All 4 training points are mandatory (Critical) when Minoxidil, Recap or Hair Actives is in the kit |
| R12 Once-daily Minoxidil | Acceptable per training (1.5–2 ml once a day, slower results) |
| R13 Referral | Critical on Route 1 (wt 3); standard on Routes 2–3 (wt 1); scored on the pitch happening |
| R15 Dedupe | One behaviour scores once |
| R16 Severities | EMI wrong = Fail; "longer plan = better result" = Critical; repeat-visit false promise = Critical |
| R17 Parked gaps | 11 open gaps (3, 6, 9, 11, 18, 26, 28, 36, 38, 40, 47) leave their rows unchanged pending a ruling |
| Q1 Hairline / crown | Hairline: regrowth in about 30% of cases, never guaranteed. Crown regrowth only from Stage 2+ with Minoxidil 5% in the kit. Stage 6 / coin-size patch: possible but never assured. |

### 3.5 `<status_values>`
| Status | Meaning |
|---|---|
| Pass | Requirement met for this route, in meaning if not in exact words, in any language |
| Normal Fail | A "→ Fail" condition of the row is met |
| Critical Fail | A "→ Critical Fail" condition is met. **Fails the visit regardless of score.** |
| NA | The row does not apply to this route, or its NA condition is met (e.g. the objection was never raised) |
| Needs CRM | The outcome depends on a CRM fact that is UNKNOWN and not in the transcript |

### 3.6 `<language_handling>` (L1–L7)
- Marathi and Hindi marker words, so Claude recognises the language in Roman script ("tumcha stage tin aahe").
- A three-language glossary of key terms: hair fall, dandruff, scalp, migraine, BP, pregnant, EMI, discount, etc.
- Product names that speech recognition garbles (e.g. "monoxidil", "hair rus", "nasal ghee") are read as the product.
- Tone fails on language only if the customer shows they cannot follow and the coach doesn't adapt.
- Evidence is quoted in the original script, with an English gloss in `[brackets]`.
- Garbled speech-to-text → Low confidence plus a "transcript risk" tag.

### 3.7 `<global_audit_rules>` (G1–G14)
These are the rules that make a transcript audit fair to the coach:
- **G4 Recording gaps:** never fail a timing rule for audio that does not exist.
- **G5 Speaker labels** are often wrong in store recordings. Claude decides who spoke from the content.
- **G6 Silences** hide the tablet hair test, scalp scan and payment. A row is never failed only because a point falls in a silence.
- **G7 Screen-led explanation:** a transcript cannot show a screen. Rows that require the coach to *tell* the customer need the content spoken. "Screen pe dekhiye" alone fails, and such cases are tagged *G7-screen* for a human to check.
- **G11:** information the customer volunteers counts as asked only if the coach acknowledges it and acts on it.
- **G12 Route first:** the route and Continuing / Starting New are settled before scoring, because they decide which rows apply and how critical they are.
- **G13:** CRM Documentation needs the CRM visit summary, otherwise Needs CRM.

### 3.8 `<step_0_call_facts>` (F01–F39)
Before scoring, Claude settles 39 call facts (route, Continuing / Starting New, kit contents, order placed, stage, gender, age, serum in kit, …). For each fact it gives the answer, the source (CRM, transcript quote with time, or inferred) and the rows the fact switches on or off. If the CRM contradicts the transcript, Claude trusts the **transcript for what was said** and the **CRM for what exists**, and logs a CRM risk.

### 3.9 `<in_store_framework>`: the 99 rows
Each row is written out in full, in this structure:

```
[ID] Name · Section · allowed: Pass / Normal Fail / Critical Fail / NA
  Applies:   R1 … | R2 … | R3 …
  Scored as: R1 Critical/non-critical · R2 … · R3 …  (BAU note)
  Checks:    what the row is checking, with its script reference
  PASS  condition >>> Pass            (+ the Hinglish sample line)
  FAIL  condition >>> Fail / Critical Fail
  NA    condition
```

There are 61 framework checks in 8 sections, 25 objection scenarios (OH-01…OH-25) and 13 doctor-consultation SOPs (SOP-01…SOP-13). Their criticality per route is listed in **Appendix A**.

### 3.10 `<edge_cases>` and `<product_science>`
- **Edge cases:** the QA team's list of edge cases, inserted at run time. The team can edit it in the dashboard, and the prompt version label shows when it has been edited.
- **Product science:** the training reference. It covers the 3 sciences, recommended plan length by stage, age and condition, and the stage → serum mapping (Stage 1 → Hair Actives; Stages 2–5 → Minoxidil 5%; Stage 6 → Minoxidil with no regrowth assurance). It restates the no-claims rule.

### 3.11 `<output_audit_mode>`, `<compare_mode>`, `<behaviour>`
- **AUDIT mode:** fill the call facts, then the rows the app asks for, in framework order. The dashboard calculates the score.
- **COMPARE mode:** normalise the manual audit (labels in any language), measure recall and specificity, then diagnose mismatches (see §6).
- **Behaviour:** don't ask questions in AUDIT mode. Never change a status to match the manual audit without a written CAL rule. Keep reasoning short.

---

## 4. What Claude returns (the output contract)

The app adds an `<app_output_contract>` asking for **one JSON object and nothing else**. To keep the answer short (writing the answer is most of an audit's time), the shape is compact:

```json
// illustrative example, not a real call
{"route":["Route 1","derived"],"lang":"Marathi + Hindi + English",
 "facts":[[1,"Route 1","transcript","quote + [gloss]","00:42"], …],
 "rows":[["2.3","Pass","asked about pregnancy and BP before recommending",
          "\"BP ki koi problem hai?\" [any BP problem?]","06:10","#10","H",""],
         ["OH-07","NA"], …],
 "ti":["transcript issues"],"crm":["CRM variable risks"]}
```

Each row holds:
- the ID and the outcome;
- what the coach did (≤20 words);
- a verbatim quote with gloss, and its timestamp;
- the rule used (e.g. `#10`, `G7-screen`, `CAL-004`);
- a confidence (H / M / L);
- flags: **R** human review, **S** screen-only, **T** transcript risk.

An NA row is just `["id","NA"]`.

The dashboard checks every outcome against the row's allowed outcomes and flags any rule breach (e.g. a Critical Fail on a row that only allows Normal Fail).

---

## 5. Scoring (done in code, not by Claude)

- **BAU score out of 100.** Two forms are imported from the revised BAU sheets:
  - Route 1, "Presales new cx Consultation": 30 lines, 10 critical.
  - Routes 2–3, "Repeat Cx visit in store": 31 lines, 12 critical.

  Each form line maps to one or more framework rows and carries a weight; the weights add up to 100. A line keeps its marks unless one of its scored rows fails. A line whose rows are NA or Needs CRM keeps its marks.
- **Critical Fail:** any Critical Fail fails the visit, whatever the score, and the call is flagged for escalation.
- **Pass rate:** passes ÷ scored rows, shown for reference.

---

## 6. Comparing with the manual auditor

1. **Matching:** the manual auditor's sheet (same layout as *Presales In-Store – Parameter wise*) is matched to dashboard calls by Case ID. Only matched calls are shown.
2. **Normalising:** manual labels in any language are mapped (Pass / Yes / ✓ / पास → Pass; Markdown / NF → Normal Fail; Fatal / गंभीर → Critical Fail; लागू नाही → NA).
3. **Measures** (the QA team's definition, with PASS as the positive class):
   - **Recall** = true pass ÷ (true pass + false fail). Low recall means Auto QA is failing coaches who did the job.
   - **Specificity** = true fail ÷ (true fail + false pass). Low specificity means Auto QA is passing real mistakes.
   - Rows where either side is NA or Needs CRM are left out of both.
4. **Feedback review (one call):** Claude is sent every row that disagrees in **one** request. For each row it returns:

   | Field | Meaning |
   |---|---|
   | confidence (0–100%) | How likely the **manual auditor's** answer is the right one for this call |
   | conversation + timestamp | The exact exchange that decides it, verbatim with gloss, or "Not said in the recording" |
   | why | 1–2 sentences citing the framework condition |
   | rule | The smallest *general* calibration rule that would make the auto audit agree, with no names or call IDs. Empty if the manual answer looks wrong. |

   A human then picks **Accept / Reject / Not sure** for each row.

Root-cause codes used in diagnosis:
- **A** Applicability (route, NA rule)
- **B** Evidence missed (paraphrase, language, speech-to-text, wrong speaker)
- **C** Threshold
- **D** Severity
- **E** Rule gap
- **F** Rule conflict
- **G** Transcript error
- **H** CRM variable missing or wrong

---

## 7. Calibration rules: how the system learns, safely

- An accepted proposal becomes a calibration rule `CAL-###`. The rule records the row, the text, the source call and the date, and is marked **humanApproved**.
- Only rules with `humanApproved = true` and status Adopted, Provisional or Conflict are inserted into `<calibration_rules>`. They take top precedence in future audits.
- **The framework text is never edited.** Rules sit on top and can be withdrawn: un-accepting a rule marks it Rejected and removes it from the prompt.
- Guard-rails written into the prompt:
  - Rules must be general and testable, grounded in the manual comment and a source, and minimal.
  - Never delete a critical safety rule (2.2, 2.3, 4.7, 6.2, 6.3, 7.7, SOP rows).
  - A rule that contradicts a written ruling is flagged ⚠ CONFLICT. Strong evidence that the manual auditor slipped is flagged ⚠ DISPUTE.
  - Don't fix false fails by loosening a rule so far that real mistakes pass, and the reverse.
- Every Accept, Reject and Not sure is saved with the call, so the decisions can be exported as an audit trail.

---

## 8. Why the prompt is built this way (design decisions)

| Decision | Reason |
|---|---|
| Full framework pasted in, not summarised | Summaries lose PASS/FAIL nuances, and the manual auditor works from the full text. |
| Per-route applicability and criticality on every row | The same behaviour is critical on one route and optional on another, and the route is the biggest source of disagreement. |
| Call facts settled first | Most wrong verdicts came from wrong applicability (wrong route, Continuing vs Starting New). |
| Evidence quote + timestamp on every verdict | Makes every verdict checkable in seconds and stops the model from inventing evidence. |
| "When in doubt, not a FAIL" + Low confidence + review flag | Being wrongly failed hurts a coach more than a borderline pass. Doubtful rows go to a human. |
| Silence / screen / speaker-label rules | Store recordings are noisy. These rules stop the coach being penalised for what the recording cannot capture. |
| Score calculated in code | Deterministic and auditable. The LLM only decides row outcomes. |
| Compact JSON output | Output length drives latency, and a compact shape keeps the full reasoning content. |
| Human-approved calibration layer | Lets the audit improve from disagreements without silently drifting from the QA team's standard. |

---

## 9. Known limitations and open items

- **Transcript quality** is the main limit. Speech-to-text errors in Marathi and mixed speech, missing speaker labels, and screen-led explanations are flagged, not resolved.
- **CRM variables** are mostly not supplied today, so rows that depend on them return Needs CRM or are inferred from the transcript (e.g. CRM Documentation 7.8).
- **Parked gaps** (R17) leave 11 rows unchanged until the QA team rules on them.
- **Calibration rules CAL-001…007** were drafted earlier and are **not yet human-approved**, so they are not in the prompt.
- **Latency:** an audit is one complex-tier request over a ~144k-character prompt. It is sent as two parallel halves to save time. No faster, less accurate model is used.
- **The manual auditor is the reference, not the truth.** The feedback review exists to separate auto-audit errors from manual slips (⚠ DISPUTE).

---

## 10. Files

| File | What it is |
|---|---|
| `app/prompt.txt` | The full prompt template (P-v5) |
| `app/rubric.json` | Framework rows, call facts, CRM variables, BAU forms (weights), rulings, edge cases |
| `src/app.js` | The dashboard. Prompt assembly is in `build()` / `varsFor()`, the audit task in `AUDIT_TASK`, the feedback review in `PROPOSE_TASK`, scoring in `scoreOf()` / `bauOf()` |
| `README.md` | How to use the dashboard |

---

## Appendix A: the 99 rows and their criticality by route

"Critical" means a fail on this row is a Critical Fail on that route. "Normal" means it is a normal fail. "if triggered" means the row is scored only when its condition occurs (e.g. the customer raises the objection), and is NA otherwise.

#### Step 0 & Opening (6)

| ID | Check | Allowed outcomes | Route 1 | Route 2 | Route 3 |
|---|---|---|---|---|---|
| 1.1 | Route Identification & Lapsed Check | Pass / Critical Fail | **Critical** | **Critical** | **Critical** |
| 1.2 | Introduction | Pass / Normal Fail / NA | Normal | Normal | Normal |
| 1.3 | Consultation Disclaimer | Pass / Normal Fail / NA | Normal | NA | NA |
| 1.4 | Treatment History & Current Status | Pass / Normal Fail / NA | NA | **Critical** | **Critical** |
| 1.5 | Continuing or Starting New Selection | Pass / Critical Fail / NA | NA | **Critical** | **Critical** |
| 1.6 | Current Concern & Reason for Visit | Pass / Critical Fail / NA | NA | Normal | Normal |

#### Hair Test & Medical Check (5)

| ID | Check | Allowed outcomes | Route 1 | Route 2 | Route 3 |
|---|---|---|---|---|---|
| 2.1 | Hair Test | Pass / Normal Fail / Critical Fail | Normal · if triggered | **Critical** · if triggered | **Critical** · if triggered |
| 2.2 | Past Hair Treatment & Medical History | Pass / Critical Fail | **Critical** | **Critical** | **Critical** |
| 2.3 | Product Eligibility, Who Can't Use | Pass / Critical Fail | **Critical** | **Critical** | **Critical** |
| 2.4 | Probing | Pass / Normal Fail / NA | Normal | NA | NA |
| 2.5 | Doctor Consultation | Pass / Normal Fail / Critical Fail | Normal | Normal | Normal |

#### Scalp Test (7)

| ID | Check | Allowed outcomes | Route 1 | Route 2 | Route 3 |
|---|---|---|---|---|---|
| 3.1 | Scalp Test Explanation | Pass / Normal Fail / Critical Fail | **Critical** · if triggered | **Critical** · if triggered | Normal · if triggered |
| 3.2 | Stage Identification | Pass / Critical Fail / NA | **Critical** | **Critical** | NA |
| 3.3 | Online vs In-Store Test Difference | Pass / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | NA |
| 3.4 | Store Baseline | Pass / Normal Fail / NA | NA | Normal | NA |
| 3.5 | Score Comparison | Pass / Normal Fail / Critical Fail / NA | NA | NA | **Critical** |
| 3.6 | Stage Re-check for Starting New | Pass / Normal Fail / NA | NA | **Critical** · if triggered | **Critical** · if triggered |
| 3.7 | Wrong Self-Selected Stage Correction | Pass / Normal Fail / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |

#### Plan & Kit Explanation (10)

| ID | Check | Allowed outcomes | Route 1 | Route 2 | Route 3 |
|---|---|---|---|---|---|
| 4.1 | Expectation Setting, Treatment Timeline | Pass / Normal Fail / Critical Fail | **Critical** · if triggered | Normal · if triggered | Normal · if triggered |
| 4.2 | Root Causes | Pass / Critical Fail / NA | **Critical** | **Critical** · if triggered | **Critical** · if triggered |
| 4.3 | Phase-wise Journey & Product Timeline | Pass / Critical Fail / NA | **Critical** | **Critical** · if triggered | **Critical** · if triggered |
| 4.4 | Traya's 3 Sciences | Pass / Normal Fail / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| 4.5 | Trust Building | Pass / Normal Fail / Critical Fail / NA | Normal | NA | NA |
| 4.6 | Plan & Product Explanation | Pass / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |
| 4.7 | Product Safety & Who Can't Use Guidance | Pass / Critical Fail / NA | **Critical** | **Critical** | **Critical** |
| 4.8 | Long-term or Lifelong Use | Pass / Critical Fail / NA | NA | **Critical** | **Critical** |
| 4.9 | Hairline Expectation | Pass / Normal Fail / Critical Fail / NA | **Critical** · if triggered | Normal · if triggered | Normal · if triggered |
| 4.10 | Consistency | Pass / Normal Fail | Normal | Normal | Normal |

#### Order: First Order / Reorder (9)

| ID | Check | Allowed outcomes | Route 1 | Route 2 | Route 3 |
|---|---|---|---|---|---|
| 5.1 | Plan Duration & Bulk Kit Benefits | Pass / Normal Fail / Critical Fail / NA | Normal | Normal · if triggered | Normal · if triggered |
| 5.2 | Reorder Pitch | Pass / Critical Fail / NA | NA | **Critical** | **Critical** |
| 5.3 | Understand Before Pitch & Bulk Kit | Pass / Normal Fail / NA | NA | Normal · if triggered | Normal · if triggered |
| 5.4 | Scheduled Delivery | Pass / Normal Fail / NA | NA | Normal · if triggered | Normal · if triggered |
| 5.5 | EMI Option | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| 5.6 | Discounts & Online Offer Handling | Pass / Normal Fail / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| 5.7 | Order & Payment | Pass / Normal Fail / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| 5.8 | Hesitation Probing | Pass / Normal Fail / NA | Normal · if triggered | NA | NA |
| 5.9 | Customer Wants to Think About It | Pass / Normal Fail / NA | Normal · if triggered | NA | NA |

#### Usage, App & Follow-up (5)

| ID | Check | Allowed outcomes | Route 1 | Route 2 | Route 3 |
|---|---|---|---|---|---|
| 6.1 | Traya App | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| 6.2 | How to Use & Dosage | Pass / Normal Fail / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |
| 6.3 | Shedding | Pass / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |
| 6.4 | Follow-ups & Support | Pass / Normal Fail / NA | Normal | NA | NA |
| 6.5 | Next Scalp Test Booking | Pass / Normal Fail / Critical Fail / NA | Normal · if triggered | **Critical** · if triggered | **Critical** · if triggered |

#### Closing & Throughout (8)

| ID | Check | Allowed outcomes | Route 1 | Route 2 | Route 3 |
|---|---|---|---|---|---|
| 7.1 | Closing | Pass / Normal Fail | Normal | Normal | Normal |
| 7.2 | Customer Testimonials | Pass / Normal Fail / NA | Normal | NA | NA |
| 7.3 | Concern & Objection Handling | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| 7.4 | Follow the Correct SOP | Pass / Critical Fail / NA | NA | **Critical** | **Critical** |
| 7.5 | Referral Program | Pass / Normal Fail | **Critical** | Normal | Normal |
| 7.6 | Process Compliance & Customer Insighting | Pass / Normal Fail / NA | NA | Normal | Normal |
| 7.7 | No False Commitment or Wrong Information | Pass / Critical Fail | **Critical** | **Critical** | **Critical** |
| 7.8 | CRM Documentation | Pass / Critical Fail | **Critical** | **Critical** | **Critical** |

#### CX Parameters (11)

| ID | Check | Allowed outcomes | Route 1 | Route 2 | Route 3 |
|---|---|---|---|---|---|
| 8.1 | Professional Conduct | Pass / Critical Fail | **Critical** | **Critical** | **Critical** |
| 8.2 | Active Listening & Personalisation | Pass / Normal Fail | Normal | Normal | Normal |
| 8.3 | Interruption | Pass / Normal Fail | Normal | Normal | Normal |
| 8.4 | Clarity | Pass / Normal Fail | Normal | Normal | Normal |
| 8.5 | Assurance & Motivation | Pass / Normal Fail | Normal | Normal | Normal |
| 8.6 | Deflection | Pass / Critical Fail / NA | **Critical** | **Critical** | **Critical** |
| 8.7 | Acknowledgement | Pass / Normal Fail | Normal | Normal | Normal |
| 8.8 | Tone | Pass / Critical Fail | **Critical** | **Critical** | **Critical** |
| 8.9 | Repetition | Pass / Normal Fail | Normal | Normal | Normal |
| 8.10 | POIs / Customer Engagement | Pass / Normal Fail | Normal | Normal | Normal |
| 8.11 | Overcomplication | Pass / Critical Fail | **Critical** | **Critical** | **Critical** |

#### Objection scenarios (25)

| ID | Check | Allowed outcomes | Route 1 | Route 2 | Route 3 |
|---|---|---|---|---|---|
| OH-01 | “Do I have to take all of these together?” | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-02 | “Can I take just one month, or a shorter plan?” | Pass / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-03 | “I get a higher discount online.” | Pass / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-04 | “What if my delivery doesn't happen?” | Pass / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-05 | “How does EMI work?” | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-06 | “I want to think about it.” | Pass / Normal Fail / NA | Normal · if triggered | NA | NA |
| OH-07 | Hair transplant history | Pass / Normal Fail / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-08 | PRP sessions | Pass / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-09 | Derma roller | Pass / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-10 | Alopecia Areata | Pass / Normal Fail / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-11 | Psoriasis or seborrheic dermatitis | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-12 | “Will Minoxidil or Hair Vitamin affect my sexual life?” | Pass / Normal Fail / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-13 | “I can't apply Minoxidil twice a day.” | Pass / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-14 | Itching or dryness on Minoxidil | Pass / Normal Fail / NA | NA | Normal · if triggered | Normal · if triggered |
| OH-15 | “Minoxidil is giving me dandruff / white flakes.” | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-16 | Helmet, cap, sun or daily oiling after Minoxidil | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-17 | Hair colour during treatment | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-18 | “I wash my hair every day.” | Pass / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-19 | Alcohol | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-20 | Planning to conceive | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-21 | Unable to swallow Hair Vitamin capsule | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-22 | Nasal Ghrit concerns | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-23 | Two hormonal conditions | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-24 | “Is my hair fall normal?” | Pass / Normal Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |
| OH-25 | Greying | Pass / Critical Fail / NA | Normal · if triggered | Normal · if triggered | Normal · if triggered |

#### Medical screening SOPed (13)

| ID | Check | Allowed outcomes | Route 1 | Route 2 | Route 3 |
|---|---|---|---|---|---|
| SOP-01 | Migraine | Pass / Critical Fail / NA | **Critical** · if triggered | NA | NA |
| SOP-02 | Heart-related concerns | Pass / Critical Fail / NA | **Critical** · if triggered | NA | NA |
| SOP-03 | Recent surgery | Pass / Critical Fail / NA | **Critical** · if triggered | NA | NA |
| SOP-04 | Other medical conditions needing a doctor | Pass / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |
| SOP-05 | Concern after using Traya products | Pass / Critical Fail / NA | NA | **Critical** · if triggered | **Critical** · if triggered |
| SOP-06 | Low BP, heart issue or recent heart surgery | Pass / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |
| SOP-07 | Migraine or headache after using Minoxidil | Pass / Critical Fail / NA | NA | **Critical** · if triggered | **Critical** · if triggered |
| SOP-08 | Pregnant or breastfeeding | Pass / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |
| SOP-09 | Liver conditions or dialysis | Pass / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |
| SOP-10 | IBS, IBD, peptic or stomach ulcer, diarrhoea | Pass / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |
| SOP-11 | Respiratory issues or nose bleed | Pass / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |
| SOP-12 | Under 18, or already on multivitamins | Pass / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |
| SOP-13 | Folliculitis or Minoxidil allergy | Pass / Critical Fail / NA | **Critical** · if triggered | **Critical** · if triggered | **Critical** · if triggered |