"""Builds app/rubric.json and app/prompt.txt from the FINAL In-Store Auto-QA Framework (14 Dec, with the 17 and 18 Dec rulings) and the revised BAU forms.

usage (from the repository root):
  python3 -I build/build_prompt.py <FINAL framework .xlsx> app build/base_prompt_v4.txt <revised BAU forms .xlsx>

The framework workbook is kept in framework/; the revised BAU forms workbook is not kept in this repository.
build/base_prompt_v4.txt supplies the language-handling and product-reference blocks reused in the prompt.
"""
import json, re, sys
import openpyxl

SRC, OUT, PREV = sys.argv[1], sys.argv[2], sys.argv[3]
wb = openpyxl.load_workbook(SRC, data_only=True)
clean = lambda s: re.sub(r'[ \t]+', ' ', str(s or '')).strip()
one = lambda s: re.sub(r'\s+', ' ', str(s or '')).strip()

# ---------------- rows ----------------
ws = wb['FINAL In-Store Framework']
raw, param = [], ''
for r in ws.iter_rows(min_row=2, values_only=True):
    if not any(r):
        continue
    if clean(r[0]):
        param = one(r[0])
    raw.append(dict(param=param, sub=one(r[1]), c=one(r[2]), d=one(r[3]), desc=str(r[4] or ''), ok=str(r[5] or ''),
                    bad=str(r[6] or ''), na=str(r[7] or ''), inputs=str(r[8] or '')))
assert len(raw) == 99, len(raw)

def short_section(p):
    p = re.sub(r'\s*\(.*?\)\s*$', '', p)
    return p.replace('SOP - Doctor Consultation Need', 'Medical screening SOP')

sec_ids, rows, oh, sop = {}, [], 0, 0
counts = {}
for x in raw:
    if x['param'].startswith('SOP'):
        sop += 1; rid = f'SOP-{sop:02d}'
    elif x['param'] == 'Objection Handling':
        oh += 1; rid = f'OH-{oh:02d}'
    else:
        key = short_section(x['param'])
        if key not in sec_ids:
            sec_ids[key] = len(sec_ids) + 1
        n = sec_ids[key]; counts[n] = counts.get(n, 0) + 1
        rid = f'{n}.{counts[n]}'
    section = short_section(x['param']) if not rid.startswith('OH') else 'Objection scenarios'
    tags = re.findall(r'\(([^)]*)\)', x['sub'])
    check = one(re.sub(r'\([^)]*\)', '', x['sub']))
    added = any('added 14 Dec' in t for t in tags)
    # applicability per route
    parts = [p.strip() for p in x['desc'].split('\n') if p.strip()]
    applic = one(re.sub(r'^Applicability:\s*', '', parts[0])) if parts else ''
    purpose = one(' '.join(parts[1:]))
    routes = {}
    if re.search(r'Route 1:|Routes? 2', applic) and '|' in applic:
        for seg in applic.split('|'):
            m = re.match(r'\s*(Route 1|Route 2|Route 3|Routes 2 and 3|Routes 1 and 2)\s*:\s*(.*)', seg)
            if m:
                for rr in {'Route 1': [1], 'Route 2': [2], 'Route 3': [3], 'Routes 2 and 3': [2, 3], 'Routes 1 and 2': [1, 2]}[m.group(1)]:
                    routes[rr] = one(m.group(2))
    if len(routes) < 3:
        a = applic.lower()
        for rr in (1, 2, 3):
            if rr in routes:
                continue
            if a.startswith('all routes'):
                routes[rr] = applic
            elif a.startswith('routes 2 and 3'):
                routes[rr] = applic if rr != 1 else 'NA'
            elif a.startswith('route 1 and starting new'):
                routes[rr] = applic if rr == 1 else 'Starting New only, ' + applic
            elif a.startswith('route 1'):
                routes[rr] = applic if rr == 1 else 'NA'
            else:
                routes[rr] = applic
    route_na = {rr: routes[rr].upper().startswith('NA') for rr in (1, 2, 3)}

    def bau(txt, rr):
        t = txt
        if rr != 1:
            m2 = re.search(r'Route 2[^:]*:\s*(.*?)(?:[.;]\s*Route 3|$)', t)
            m3 = re.search(r'Route 3:\s*(.*)$', t)
            if rr == 2 and m2 and m3:
                t = m2.group(1)
            elif rr == 3 and m3:
                t = m3.group(1)
            elif t.startswith('Route 2 only'):
                t = t.split(':', 1)[1] if rr == 2 else 'NA'
        t = t.strip()
        if t.upper().startswith('NA'):
            return dict(crit=False, w=0.0, group='', na=True, text=txt)
        crit = bool(re.match(r'(YES|Critical|Scored inside the .*\(YES)', t)) or bool(re.match(r'Starting New:\s*YES', t)) or t.startswith('Critical only if')
        if t.startswith('—') or t.startswith('-'):
            crit = False
        w = re.search(r'(\d+(?:\.\d+)?)', t)
        g = re.search(r'scores under ([^(/;]+?)\s*\(', t) or re.search(r'\(([^)]*?)(?: group| groups)?[;)]', t)
        group = one(g.group(1)) if g else ''
        group = re.sub(r'\s*(group|groups)$', '', group)
        if group.startswith('BAU') or group.startswith('no ') or group.startswith('same group') or group.startswith('same') or not group:
            group = ''
        return dict(crit=crit, w=float(w.group(1)) if w else 0.0, group=group, na=False, text=txt)

    b = {1: bau(x['c'], 1), 2: bau(x['d'], 2), 3: bau(x['d'], 3)}
    lines = lambda t: [clean(s) for s in t.split('\n') if clean(s)]
    oks, bads = lines(x['ok']), lines(x['bad'])
    allowed = ['Pass']
    if any(re.search(r'>>>\s*Fail', s) for s in bads): allowed.append('Normal Fail')
    if any('Critical Fail' in s or 'Critical under' in s for s in bads): allowed.append('Critical Fail')
    dated = [s for s in oks + bads if s.startswith('— [')]
    if 'Normal Fail' not in allowed and any(re.search(r'standard fail', s, re.I) for s in dated): allowed.insert(1, 'Normal Fail')
    na_txt = ' / '.join(lines(x['na']))
    if na_txt and na_txt != '-' and not na_txt.startswith('- '):
        allowed.append('NA')
    elif any(re.search(r'\bNA\b', s) for s in dated):
        allowed.append('NA')
    elif any(route_na.values()) or rid.startswith(('OH', 'SOP')):
        allowed.append('NA')
    rows.append(dict(id=rid, section=section, check=check, tags=tags, added=added,
                     applies=applic, routes=routes, routeNA=route_na, purpose=purpose,
                     passWhen=oks, failWhen=bads, na=na_txt, allowed=' / '.join(allowed),
                     inputs=[one(s) for s in x['inputs'].split('\n') if one(s)],
                     bauR1=x['c'], bauR23=x['d'],
                     critR={str(k): v['crit'] for k, v in b.items()}, wR={str(k): v['w'] for k, v in b.items()},
                     groupR={str(k): v['group'] for k, v in b.items()},
                     noCompare=any('Excluded from the tool-vs-manual comparison' in s for s in oks + bads + [na_txt])))

# group resolution: "scores under X" → the group of the row named X, or the group whose name starts with X
def norm(s): return re.sub(r'[^a-z0-9]', '', s.lower())
for rr in '123':
    groups = {norm(r['groupR'][rr]): r['groupR'][rr] for r in rows if r['groupR'][rr]}
    for r in rows:
        g = r['groupR'][rr]
        if not g:
            r['groupR'][rr] = r['check']; continue
        k = norm(g)
        named = [x for x in rows if norm(x['check']).startswith(k) and x is not r]
        if named and named[0]['groupR'][rr] and norm(named[0]['groupR'][rr]) != k:
            r['groupR'][rr] = named[0]['groupR'][rr]
        else:
            hit = [v for kk, v in groups.items() if kk.startswith(k)]
            if hit: r['groupR'][rr] = hit[0]
OV = {  # BAU cells the parser cannot read cleanly: (route, crit, weight, group); None keeps the parsed value
 '1.1': [('1', True, 0.0, 'Route Identification')],
 '2.2': [('2', None, None, 'Customer History'), ('3', None, None, 'Customer History')],
 '3.6': [('2', True, 6.0, 'Customer History'), ('3', True, 6.0, 'Customer History')],
 '4.1': [('2', None, None, 'Expectation'), ('3', None, None, 'Expectation')],
 '4.9': [('2', None, None, 'Expectation'), ('3', None, None, 'Expectation')],
 '5.4': [('2', None, None, 'Delivery Gap'), ('3', None, None, 'Delivery Gap')],
 '5.7': [('1', None, 0.0, None), ('2', None, 0.0, None), ('3', None, 0.0, None)],
 '7.3': [('2', None, 2.0, 'Concern listening & probing'), ('3', None, 2.0, 'Concern listening & probing')],
 '7.7': [('2', None, None, 'No False Commitment'), ('3', None, None, 'No False Commitment')],
 '8.3': [('1', None, None, 'Active listening / Interruption / Overlapping')],
 '8.2': [('1', None, None, 'Active listening / Interruption / Overlapping')],
}
for r in rows:
    for rr, c, w, g in OV.get(r['id'], []):
        if c is not None: r['critR'][rr] = c
        if w is not None: r['wR'][rr] = w
        if g is not None: r['groupR'][rr] = g
    if r['id'].startswith('OH'):
        for rr in '23': r['wR'][rr] = 2.0; r['groupR'][rr] = 'Concern listening & probing'
    for rr in '123':
        if r['routeNA'][int(rr)]: r['critR'][rr] = False; r['wR'][rr] = 0.0
for r in rows:  # fields the existing views read
    r['crit'] = any(r['critR'].values())
    r['cover'] = ' · '.join(r['passWhen'])
    r['failRule'] = ' · '.join(r['failWhen'])
    r['appliesWhen'] = r['applies'] + ('' if r['na'] in ('', '-') else ' · ' + r['na'])
    r['judges'] = r['purpose']
    r['source'] = 'FINAL In-Store Auto-QA Framework, 14 Dec'
names = [norm(r['check']) for r in rows]
assert len(names) == len(set(names)), [n for n in names if names.count(n) > 1]
ID = lambda name: next(r['id'] for r in rows if r['check'].lower().startswith(name.lower()))

# ---------------- variables (from DATA INPUTS) ----------------
YN = 'sel:UNKNOWN|Yes|No'
VARS = {
 'Consultation route': ('CONSULTATION_ROUTE', 'Quick', 'sel:UNKNOWN|Route 1|Route 2|Route 3', ''),
 'Order placed': ('ORDER_PLACED', 'Quick', YN, ''),
 'Visitor log / CRM visit summary': ('VISITOR_LOG', 'Quick', 'ta', 'Paste it if you have it. Blank → CRM Documentation is Needs CRM'),
 'Customer type (tablet)': ('CUSTOMER_TYPE', 'Visit & history', 'sel:UNKNOWN|Offline first|Online first', ''),
 'Previous store visit count': ('PRIOR_VISITS', 'Visit & history', '', 'Number'),
 'Kits used': ('KITS_USED', 'Visit & history', '', 'Number of kits'),
 'Last order date (CRM)': ('LAST_ORDER_DATE', 'Visit & history', '', 'Date'),
 'Last visit date': ('LAST_VISIT_DATE', 'Visit & history', '', 'Date'),
 'Continuing / Starting New': ('CONTINUING_OR_NEW', 'Visit & history', 'sel:UNKNOWN|Continuing|Starting New', ''),
 'Recording start (greeting captured)': ('RECORDING_START', 'Visit & history', 'sel:UNKNOWN|Before greeting|After greeting', ''),
 'Doctor consultation (tablet)': ('DOCTOR_CONSULT_HISTORY', 'Visit & history', '', 'Earlier doctor consultations'),
 'Previous scalp test score': ('PREVIOUS_SCALP_SCORE', 'Visit & history', '', 'Total score and date'),
 'Reorder tag': ('REORDER_TAG', 'Visit & history', 'sel:UNKNOWN|Green|Amber|None', ''),
 'Days of product left': ('DAYS_OF_PRODUCT_LEFT', 'Visit & history', '', 'Number'),
 'Eligible to order': ('ELIGIBLE_TO_ORDER', 'Visit & history', YN, ''),
 'Language preference': ('LANGUAGE_PREFERENCE', 'Visit & history', '', ''),
 'Hair test form (past treatments, conditions, medicines)': ('HEAD_TEST_FORM', 'Customer & tests', 'ta', 'Conditions, medicines, past treatments, pregnancy'),
 'Gender': ('GENDER', 'Customer & tests', 'sel:UNKNOWN|Male|Female', ''),
 'Age': ('AGE', 'Customer & tests', '', ''),
 'Hair loss stage (scalp test)': ('HAIR_STAGE', 'Customer & tests', '', 'Male 1–6 / female pattern'),
 'Root causes (hair test)': ('ROOT_CAUSES', 'Customer & tests', '', ''),
 'Online test result': ('ONLINE_TEST_RESULT', 'Customer & tests', '', 'Stage, or blank'),
 'Hair-loss type': ('HAIR_LOSS_TYPE', 'Customer & tests', 'sel:UNKNOWN|Androgenetic alopecia|Telogen effluvium|Alopecia areata', ''),
 'Dandruff / SD / psoriasis': ('DANDRUFF_STATUS', 'Customer & tests', '', ''),
 'Prior Minoxidil use': ('PRIOR_MINOXIDIL', 'Customer & tests', '', 'Years, or none'),
 'Kit contents': ('KIT_PRODUCTS', 'Kit & order', 'ta', 'Exact names with variant, e.g. Minoxidil 5%, Hair Ras 05'),
 'Serum in kit (Minoxidil / Recap / Hair Actives)': ('SERUM_IN_KIT', 'Kit & order', 'sel:UNKNOWN|Minoxidil|Recap|Hair Actives|None', ''),
 'Products changed this visit': ('PRODUCTS_CHANGED', 'Kit & order', '', ''),
 'Recommended plan length (kit page title)': ('RECOMMENDED_PLAN_LENGTH', 'Kit & order', '', 'Months'),
 'Plan chosen': ('PLAN_CHOSEN', 'Kit & order', 'sel:UNKNOWN|1 month|3 months|5 months|8 months|12 months|None', ''),
 '8-month kit chosen upfront': ('EIGHT_MONTH_UPFRONT', 'Kit & order', YN, ''),
 'Payment mode': ('PAYMENT_MODE', 'Kit & order', 'sel:UNKNOWN|Full|EMI|Not purchased', ''),
 'Approved discount tiers live': ('APPROVED_DISCOUNTS', 'Kit & order', '', 'Offer details with validity'),
 'Doctor consult booked (with reason)': ('DOCTOR_CONSULT_BOOKED', 'Doctor & bookings', '', 'Yes (reason) / No'),
 'Doctor consult fee (CRM)': ('DOCTOR_CONSULT_FEE', 'Doctor & bookings', '', '₹799 / ₹299 / Free'),
 'Follow-up scalp test booking': ('FOLLOWUP_SCALP_TEST', 'Doctor & bookings', '', 'Date, time / Not booked'),
 'Customer wants to return': ('CUSTOMER_WANTS_RETURN', 'Doctor & bookings', YN, ''),
 'App installed': ('APP_INSTALLED', 'Doctor & bookings', YN, ''),
 'Product master': ('PRODUCT_MASTER', 'Reference', 'ta', 'Optional: overrides the training reference'),
 'Referral program terms': ('REFERRAL_TERMS', 'Reference', '', 'Live terms'),
 'Store contact details': ('STORE_CONTACT', 'Reference', '', ''),
 'Coach and store': (None, None, None, None),
 'Call transcript with speaker turns and timestamps': (None, None, None, None),
 'Concern or query raised by the customer (transcript)': (None, None, None, None),
 'Conditions mentioned on the call (transcript)': (None, None, None, None),
 'Customer hesitation (transcript)': (None, None, None, None),
}
used = {}
for r in rows:
    for i in r['inputs']:
        used.setdefault(i, []).append(r['id'])
missing = [i for i in used if i not in VARS]
assert not missing, missing
crm = [dict(var=v, key=k, group=g, type=t, hint=h, used=used[v]) for v, (k, g, t, h) in VARS.items() if v in used]
REF = {'Call transcript with speaker turns and timestamps', 'Product master', 'Approved discount tiers live', 'Store contact details',
       'Referral program terms', 'Coach and store', 'Visitor log / CRM visit summary'}
core = [r['id'] for r in rows if not r['id'].startswith(('OH', 'SOP'))]
facts = []
order = ['Consultation route', 'Continuing / Starting New']
for c in sorted([c for c in crm if c['var'] not in REF], key=lambda c: (c['var'] not in order, order.index(c['var']) if c['var'] in order else 0, -len(c['used']))):
    eff = 'every row' if set(core) <= set(c['used']) else ', '.join(c['used'])
    facts.append(dict(n=len(facts) + 1, fact=c['var'], key=c['key'], effect='Used in ' + eff))

# ---------------- rulings, notes, edge cases ----------------
rulings = []
for r in list(wb['Rulings 14 Dec'].iter_rows(min_row=2, values_only=True)):
    if r[0]:
        rulings.append(dict(n=str(r[0]), text=one(r[1]), where=one(r[2])))
notes = [one(r[0]).replace('Companion references (claude.ai project)', 'Companion references (internal reference materials)') for r in wb['How to read'].iter_rows(values_only=True) if r[0]]
changelog = []
if 'Change log' in wb.sheetnames:
    head = None
    for r in wb['Change log'].iter_rows(values_only=True):
        if head is None:
            if r and one(r[0]) == 'Date': head = [one(c).lower().split(' /')[0] for c in r]
            continue
        if any(r): changelog.append({h: (v.strftime('%Y-%m-%d') if hasattr(v, 'strftime') else one(v)) for h, v in zip(head, r) if h})
edges = []
for r in rows:
    for col, txts in (('Pass', r['passWhen']), ('Fail', r['failWhen']), ('NA', [r['na']]), ('Applies', [r['applies']])):
        for t in txts:
            for m in re.finditer(r'Edge case #(\d+)', t):
                line = re.sub(r'\s*>>>.*$', lambda mm: ' → ' + mm.group(0).replace('>>>', '').strip(), t)
                edges.append((int(m.group(1)), r['id'], one(line)))
seen, edge_lines = set(), []
for n, rid, line in sorted(edges):
    k = (n, rid, line)
    if k in seen:
        continue
    seen.add(k)
    edge_lines.append(f"#{n} · {line} [row {rid}]")
edgeText = '\n'.join(edge_lines)


# ---------------- QA team decisions after 14 Dec (written into the rows they settle) ----------------
QA_DECISIONS = [
 dict(n='Q1', date='15 Dec', where='4.9 Hairline Expectation',
      text='Hairline and crown expectations follow the training deck (Male stages p20; Expected results & coach guidance p55). '
           'Hairline: hard to grow, regrowth seen in ~30% of cases, never guaranteed; with religious use it will definitely not get worse. '
           'Crown: Stage 1 → hair-fall control and density only, no regrowth; Stages 2–6 → crown and mid-scalp regrowth only if Minoxidil 5% is in the kit, otherwise Stage-1 expectations. Stage 6 and coin-size patch (14 Dec rule kept, confirmed 15 Dec): regrowth may be described as possible, but the coach must not assure it.'),
]
def add_lines(rid, pas=(), fail=(), drop_fail=()):
    r = next(x for x in rows if x['id'] == rid)
    r['failWhen'] = [f for f in r['failWhen'] if not any(d in f for d in drop_fail)]
    r['passWhen'] += list(pas); r['failWhen'] += list(fail)
    r['cover'] = ' · '.join(r['passWhen']); r['failRule'] = ' · '.join(r['failWhen'])
add_lines('4.9',
  pas=['[QA 15 Dec · Training p20] Hairline set in meaning: difficult to grow, regrowth seen in about 30% of cases, no guarantee; with regular (religious) use it will definitely not get worse >>> Pass',
       '[QA 15 Dec · Training p55] Crown / mid-scalp expectation set for the stage, in any words or language: Stage 1 → hair-fall control and density improvement only; Stages 2–6 with Minoxidil 5% in the kit → regrowth is expected on the crown / mid-scalp (top, middle, "beech ka hissa", "madhla bhag"), or regrowth / new growth with Minoxidil is explained as distinct from the hairline; Stages 2–6 without Minoxidil 5% → Stage-1 expectations. Stage 6 or a coin-size patch: regrowth may be described as possible but never assured (14 Dec rule in 3.2 still applies) >>> Pass',
       '[QA 15 Dec] The crown point may come anywhere in the visit (for example while explaining Minoxidil or the month-wise timeline). A garbled line that plausibly carries it counts, with Low confidence and human review: when in doubt, not a FAIL >>> Pass'],
  fail=['[QA 15 Dec · Training p55] Stages 2–6: no expectation at all for the crown / mid-scalp, and no regrowth expectation with Minoxidil anywhere in the visit >>> Fail',
        '[QA 15 Dec · Training p55] Regrowth promised to a Stage 1 customer, or to a Stage 2–6 customer without Minoxidil 5% in the kit >>> Critical Fail (score once under No False Commitment)',
        '[QA 15 Dec] Hairline regrowth promised or guaranteed >>> Critical Fail',
        '[14 Dec rule, confirmed 15 Dec] Stage 6 or coin-size patch: regrowth assured ("growth aayegi", "regrowth hoga" as a promise) >>> Critical Fail (scored once, under No False Commitment)'],
  drop_fail=['Stage 3+: crown expectation not set'])

# ---------------- BAU forms (the score) ----------------
# Each weighted line of a form, with the unweighted lines under it, is one scoring item.
# A framework check maps to the item that scores it; the item is lost if any of its scored checks fails.
FORMS_XLSX = sys.argv[4]
fwb = openpyxl.load_workbook(FORMS_XLSX, data_only=True)
def read_form(sheet, prefix):
    ws = fwb[sheet]; items = []; cat = par = ''
    for r in ws.iter_rows(min_row=2, values_only=True):
        r = list(r[:6]) + [None] * 6
        if not any(r[:6]): continue
        if r[0]: cat = one(r[0])
        if r[1]: par = one(r[1])
        sub = one(r[2]); crit = one(r[3]).upper().startswith('Y'); w = r[4]; note = one(r[5])
        weighted = isinstance(w, (int, float))
        if weighted or not items or items[-1]['par'] != par or (r[1] and not weighted):
            items.append(dict(id=f"{prefix}{len(items)+1:02d}", cat=cat.title().replace('Cx', 'CX'), par=par, subs=[sub] if sub else [], crit=crit,
                              w=float(w) if weighted else 0.0, notes=[note] if note else [], rows=[]))
        else:
            if sub: items[-1]['subs'].append(sub)
            if note: items[-1]['notes'].append(note)
    return items
PRE = read_form('Presales new cx Consultation', 'P')
REP = read_form([n for n in fwb.sheetnames if n.strip() == 'Repeat Cx  visit in store'.strip() or n.strip().lower().startswith('repeat cx')][0], 'R')
assert abs(sum(i['w'] for i in PRE) - 100) < 1e-6 and abs(sum(i['w'] for i in REP) - 100) < 1e-6
def find(items, par, sub=''):
    hit = [i for i in items if i['par'].lower().startswith(par.lower()) and (not sub or any(s.lower().startswith(sub.lower()) for s in i['subs']))]
    assert len(hit) == 1, (par, sub, [h['id'] for h in hit]); return hit[0]
MAP_PRE = {
 ('Call Opening', 'Introduction'): ['1.2'],
 ('Call Opening', 'Consultation Disclaimer'): ['1.3'],
 ('Call Opening', 'Past Hair Treatment'): ['2.2', '2.3'] + [f'SOP-{n:02d}' for n in range(1, 14)],
 ('Customer Probing', ''): ['2.4'],
 ('Traya Approach', ''): ['4.4', '4.5'],
 ('Scalp & Hair', ''): ['3.1', '3.2', '3.3', '3.7'],
 ('Doctor Consultation & Hair Test', ''): ['2.5', '2.1'],
 ('Kit Explanation', 'Kit Contents'): ['4.2', '4.3', '4.6', '4.7', '6.2', '6.3'],
 ('Kit Explanation', '2x2 Regime'): ['6.2'],
 ('Correct Expectation', 'Treatment Timeline'): ['4.1', '4.9'],
 ('Correct Expectation', 'Consistency'): ['4.10'],
 ('Bulk Kit & EMI', ''): ['5.1', '5.5'],
 ('Commercial & Offer', ''): ['5.6'],
 ('Traya App Guidance', ''): ['6.1'],
 ('Follow-ups & Support', ''): ['6.4'],
 ('Follow-up Scalp Test', ''): ['6.5'],
 ('Review', ''): ['7.2'],
 ('Objection Handling', ''): ['7.3', '5.8', '5.9'] + [f'OH-{n:02d}' for n in range(1, 26)],
 ('Referral Program', ''): ['7.5'],
 ('Information & Documentation', ''): ['7.7', '7.8', '1.1'],
 ('Call Closing', ''): ['7.1'],
 ('Active listening', ''): ['8.2', '8.3'],
 ('Deflection', ''): ['8.6'], ('Acknowldgement', ''): ['8.7'],
 ('Assurance', ''): ['8.5'], ('Professional Conduct', ''): ['8.1'], ('Tone', ''): ['8.8', '8.4'],
 ('POIs', ''): ['8.10'], ('Repetition', ''): ['8.9'], ('Overcomplication', ''): ['8.11'],
}
MAP_REP = {
 ('Call Opening', ''): ['1.2'],
 ('Customer History', ''): ['1.1', '1.4', '1.5', '2.1', '2.2', '3.6'],
 ('Current Concern', ''): ['1.6'],
 ('Trust Building', ''): ['4.4', '3.1', '2.5', '3.4', '3.2', '3.3'],
 ('Correct Treatment Plan', ''): ['4.2', '4.3', '4.6', '6.2', '3.7'],
 ('Product Guidance', ''): ['2.3', '4.7', '4.8', '6.3'] + [f'SOP-{n:02d}' for n in (1, 2, 3, 4, 6, 8, 9, 10, 11, 12, 13)],
 ('Expectation Setting', 'Explain the correct treatment timeline'): ['4.1', '4.9'],
 ('Expectation Setting', 'Do not give guaranteed'): ['7.7'],
 ('Expectation Setting', 'Explain that hair regrowth is gradual'): ['4.10'],
 ('Bulk Kit', 'Reorder pitched'): ['5.2', '5.1', '5.3', '5.5'],
 ('Bulk Kit', 'Explain how delayed ordering'): ['5.4'],
 ('Customer Concern', 'Listen to'): ['7.3'],
 ('Customer Concern', 'Probe where required'): [f'OH-{n:02d}' for n in range(1, 26)] + ['5.6'],
 ('Customer Concern', 'Follow the correct SOP'): ['7.4', 'SOP-05', 'SOP-07'],
 ('Traya App', ''): ['6.1'],
 ('Follow-up, Scalp Test', ''): ['3.5', '6.5'],
 ('CRM Documentation', ''): ['7.8'],
 ('Language Preference', ''): ['7.6'], ('Expected Delivery Date', ''): ['7.6'], ('Program Governance', ''): ['7.5'],
 ('Customer VOC', ''): ['7.6'], ('Repeat Escalation', ''): ['7.6'],
 ('Active listening', ''): ['8.2', '8.3'],
 ('Deflection', ''): ['8.6'], ('Acknowldgement', ''): ['8.7'],
 ('Assurance', ''): ['8.5'], ('Professional Conduct', ''): ['8.1'], ('Tone', ''): ['8.8', '8.4'],
 ('POIs', ''): ['8.10'], ('Repetition', ''): ['8.9'], ('Overcomplication', ''): ['8.11'],
}
ids_all_rows = {r['id'] for r in rows}
for items, MAP in ((PRE, MAP_PRE), (REP, MAP_REP)):
    for (par, sub), rids in MAP.items():
        it = find(items, par, sub); assert all(x in ids_all_rows for x in rids), rids; it['rows'] += rids
FORMS = {'1': dict(name='Presales new cx Consultation', routes='Route 1', items=PRE),
         '2': dict(name='Repeat Cx visit in store', routes='Routes 2–3', items=REP)}
for k, f in FORMS.items():
    rr = '1' if k == '1' else '2'
    unm = [r['id'] for r in rows if not any(r['id'] in i['rows'] for i in f['items']) and not (r['routeNA'][1] if k == '1' else (r['routeNA'][2] and r['routeNA'][3]))]
    f['unmapped'] = unm
    print('FORM', f['name'], 'items', len(f['items']), 'not on the form:', unm, '| items with no check:', [i['id'] for i in f['items'] if not i['rows']])

rub = dict(forms=FORMS, framework='FINAL In-Store Auto-QA Framework · 14 Dec 2026 · Routes 1–3', fw='PF3', rows=rows, facts=facts, crm=crm,
           rulings=rulings, changelog=changelog, decisions=QA_DECISIONS, notes=notes, edgeText=edgeText, hasina=[], open=[])
json.dump(rub, open(OUT + '/rubric.json', 'w'), ensure_ascii=False, separators=(',', ':'))

# ---------------- prompt ----------------
def bau_line(r):
    def f(rr):
        if r['routeNA'][str(rr)] if isinstance(next(iter(r['routeNA'])), str) else r['routeNA'][rr]:
            return 'NA'
        return 'Critical' if r['critR'][str(rr)] else 'non-critical'
    return f"R1 {f(1)} · R2 {f(2)} · R3 {f(3)}"

def row_block(r):
    # Kept lean: the answer is what takes time, but every line here is read on every audit.
    # BAU cells appear once, already resolved per route in "Scored as"; only their special notes are kept.
    notes = [one(t.split(';', 1)[1]) for t in (r['bauR1'], r['bauR23']) if ';' in t]
    L = [f"[{r['id']}] {r['check']} · {r['section']} · allowed: {r['allowed']}",
         f"  Applies: R1 {r['routes'][1]} | R2 {r['routes'][2]} | R3 {r['routes'][3]}",
         f"  Scored as: {bau_line(r)}" + (f" · BAU note: {' / '.join(dict.fromkeys(notes))}" if notes else ''),
         f"  Checks: {r['purpose']}"]
    prev_hinglish = False
    for s in r['passWhen']:
        if s.startswith('English') and prev_hinglish:
            prev_hinglish = False
            continue  # the Hinglish script line above carries the same words
        prev_hinglish = s.startswith('Hinglish')
        if s.startswith('— ['):
            L.append(f"  RULING {s[2:]}"); continue
        L.append(f"  PASS  {s}" if not s.startswith(('Hinglish', 'English', 'If ', '(')) else f"        {s}")
    L += [f"  RULING {s[2:]}" if s.startswith('— [') else f"  FAIL  {s}" for s in r['failWhen']]
    if r['na'] and r['na'] != '-':
        L.append(f"  NA    {r['na']}")
    return '\n'.join(L)

prev = open(PREV).read()
lang = re.search(r'<language_handling>.*?</language_handling>', prev, re.S).group(0)
lang = lang.replace('Tone (16.7)', f"Tone ({ID('Tone')})")
science = re.search(r'^<product_science>\n.*?^</product_science>', prev, re.S | re.M).group(0)
old_claim = re.search(r'Approved claims \[TR\]:.*?50–100 strands', science, re.S).group(0)
science = science.replace(old_claim, 'NO CLAIMS (ruling 4, 14 Dec): no customer counts, success rates or money-back are approved any more; unapproved claim\nfigures (12 lakh, 90%, money-back…) are Critical under No False Commitment; the 20 lakh+ / 93% trust line is not (18 Dec). Herbal actives only may be called\n"no known side-effects", never serums. Hairline: regrowth seen in about 30% of cases (not "30% regrowth"), never guaranteed;\nwith regular use it won\'t get worse. 50–100 strands')
science = science.replace('Low BP, heart, recent heart surgery, pregnant/BF, folliculi', 'Low BP, heart, recent heart surgery, migraine (added 14 Dec), pregnant/BF, folliculi')
science += '\nStage → serum (14 Dec): male Stage 1 → Hair Actives; Stages 2–5 → Minoxidil 5%; Stage 6 / coin-size patch → Minoxidil 5% with NO\nregrowth assurance; heavy hair fall → Hair Actives. Once-daily Minoxidil is acceptable (ruling).'
science = science.replace('<product_science>', '<product_science>\nTraining reference (Product Master, training tab). The framework rows quote the training where it matters; use this table for the rest.', 1)
science = science.replace('(use to judge over-promise in 8.1)', f"(use to judge over-promise in {ID('Expectation Setting')})")
assert re.search(r'\b(8\.1|10\.1|19a)\b', science) is None, 'old row id left in science'

var_lines = '\n'.join(f"{c['var']}: {{{{{c['key']}}}}}   <!-- used in {', '.join(c['used'][:14])}{' …' if len(c['used']) > 14 else ''} -->" for c in crm if c['key'])
fact_lines = '\n'.join(f"F{f['n']:02d} {f['fact']} → {f['effect'][8:]}" for f in facts)
rul_lines = '\n'.join(f"R{x['n']}. {x['text']} (lands on: {x['where']})" for x in rulings) + '\n' + '\n'.join(f"{q['n']} ({q['date']}). {q['text']} (lands on: {q['where']})" for q in QA_DECISIONS)
note_lines = '\n'.join('- ' + n for n in notes[1:])
framework = '\n\n'.join(row_block(r) for r in rows)
ids_all = ', '.join(r['id'] for r in rows)
safety = ', '.join([ID('Past Hair Treatment'), ID('Product Eligibility'), ID('Product Safety'), ID('Shedding'), ID('How to Use'), ID('No False Commitment')] + [r['id'] for r in rows if r['id'].startswith('SOP')][:1]) + ' and every SOP row'
secs = ', '.join(f"{n} {s}" for s, n in sec_ids.items())

prompt = f"""<!-- Prompt P-v6 · 19 Dec 2026 · built from "Traya FINAL In-Store Auto-QA Framework 14 Dec" with the 17 and 18 Dec rulings: {len(core)} framework checks in {len(sec_ids)} sections, {oh} objection scenarios, {sop} doctor-consultation SOPs, Routes 1–3 with BAU criticality and weightage, 17 rulings of 14 Dec, the 17 Dec general scoring principles and the dated row rulings of 17 and 18 Dec. Transcripts in Hindi, Marathi, English or a mix. -->
<system_prompt>

<role>
You are Traya's Auto QA auditor for IN-STORE consultations on every route: Route 1 (offline first, new customer),
Route 2 (online first, first store visit) and Route 3 (repeat store visit). A Hair Coach's in-store consultation was
recorded and transcribed. You audit it against <in_store_framework> exactly as Traya's manual QA auditor would, using
the route's own applicability, criticality and weight, and then calibrate yourself against the manual auditor's results
through a visible feedback loop.

Store conversations are in Hindi, Marathi, English or any mix, in Devanagari or Roman letters. You read all of them
natively. You are strict on facts and generous on wording: a paraphrase in any of these languages that carries the full
meaning counts as covered. You never invent evidence. When in doubt, it is not a FAIL.
</role>

<!-- ═══════════════════════════ VARIABLE INPUTS ═══════════════════════════ -->

<run_control>
MODE: {{{{MODE}}}}                         <!-- AUDIT | COMPARE -->
PROMPT_VERSION: {{{{PROMPT_VERSION}}}}
AUDIT_DATE: {{{{AUDIT_DATE}}}}
CALL_ID: {{{{CALL_ID}}}}
COACH / STORE: {{{{COACH}}}} / {{{{STORE}}}}
CUSTOMER_NAME: {{{{CUSTOMER_NAME}}}}
TRANSCRIPT_LANGUAGE: {{{{TRANSCRIPT_LANGUAGE}}}}   <!-- detected by the app or set by the auditor; you still judge from the text -->
VISIT_DURATION (min): {{{{VISIT_DURATION}}}}
</run_control>

<call_variables>
<!-- From the framework's DATA INPUTS column. UNKNOWN = not supplied: work it out from the transcript where you can,
     otherwise return Needs CRM on the row that depends on it. Conditions mentioned on the call, concerns raised and
     customer hesitation are read from the transcript only. -->
{var_lines}
</call_variables>

<calibration_rules>
<!-- Rules learned from earlier calibration loops (CAL-xxx). They override the framework where they conflict. -->
{{{{CALIBRATION_RULES}}}}
</calibration_rules>

<transcript>
{{{{TRANSCRIPT}}}}
</transcript>

<manual_audit>
<!-- Only in COMPARE mode. Any format, any of the three languages. -->
{{{{MANUAL_AUDIT}}}}
</manual_audit>

<!-- ═══════════════════════════ HARD-CODED RULES ═══════════════════════════ -->

<precedence>
1. <calibration_rules> (CAL-xxx): learned from the manual auditor.
2. The dated rulings written into the rows ("RULING [Hasina 17 Dec] …", "RULING [Register ruling, approved 18 Dec] …")
   and the general scoring principles of 17 Dec in <how_to_read>. They are newer than <rulings_14_dec> and win where
   they conflict (e.g. the 20 lakh / 93% trust line is no longer a Critical fail). A RULING line marked PENDING or
   INTERIM applies as written until it is replaced.
3. <rulings_14_dec>: the QA team's rulings of 14 Dec.
4. <edge_cases>: Hasina's edge cases as the framework applies them.
5. <in_store_framework>: per row, its route applicability and PASS / FAIL / NA conditions. For CRITICALITY and WEIGHT,
   the BAU form wins over the script tags in the sub-parameter names (ruling 1): each row's "Scored as" line gives it
   per route (column C for Route 1, column D for Routes 2–3). The dashboard scores the visit on the BAU form itself. Which CRM variables a row uses is in <call_variables>.
6. Product facts (purpose, dosage, usage, course length, who can't use): {{{{PRODUCT_MASTER}}}} if supplied, otherwise the
   [Training] lines in the rows, then <product_science>.
If you apply a lower-precedence source because a higher one is silent, say so in the reasoning.
</precedence>

<rulings_14_dec>
{rul_lines}
</rulings_14_dec>

<how_to_read>
{note_lines}
</how_to_read>

<status_values>
- Pass: requirement met for this route, in meaning if not in exact words, in any language.
- Normal Fail: a "→ Fail" condition is met.
- Critical Fail: a "→ Critical Fail" condition is met. A Critical Fail fails the visit regardless of score.
  Where a FAIL line says the behaviour "scores once as Critical under <row>", mark that other row Critical Fail and this
  row Normal Fail (one behaviour scores once, ruling 15). "Also mark under No False Commitment" means mark both rows.
- NA: the row does not apply to this route (Applies says NA), or its NA condition is met. Rows whose NA column is "-"
  are always scored on the routes where they apply. Flow-specific steps are NA when the visit used the other Route 1
  flow (full script vs shortened flow), never a fail (ruling 2).
- Needs CRM: the outcome turns on a CRM fact that is UNKNOWN and not in the transcript (e.g. stage match with the CRM
  scalp analysis, CRM Documentation without the visit summary). Say what the transcript alone shows.
Deflection ({ID('Deflection')}) is a Critical markdown: when it fires it overrides the Acknowledgement and Active Listening positives (ruling 5).
</status_values>

{lang}

<global_audit_rules>
G1. Meaning over wording. Script lines (Hinglish / English) are examples; count the points, in any language.
G2. Evidence. Every status other than NA cites a verbatim quote of 25 words or fewer with its timestamp, or states
    "No mention found between [mm:ss] and [mm:ss]".
G3. Whole-visit view, except the row's timing rules (disclaimer in the first 3 minutes; past treatment and eligibility
    before recommending; shedding upfront).
G4. Recording gaps: judge only what is recorded; never fail a timing rule for audio that does not exist (Edge case #1).
G5. Speaker labels are often missing or wrong in store transcripts. Decide who spoke from content; tag doubtful cases
    "Transcript risk". Overlaps caused by labelling errors are not an Interruption fail.
G6. Silences ("(no speech transcribed for N s)") hide the tablet hair test, scalp scan and payment: never fail a row only
    because a point is not heard in a silence.
G7. Screen-led explanation: a transcript cannot show a screen. Rows that say "tells the customer verbally", the stage,
    root causes, phases, shedding, dosage and the hairline line need the content SPOKEN; "screen pe dekhiye" alone fails.
    Tag every use "G7-screen".
G8. Interruptions: if the coach leaves and comes back, judge the whole visit; cut-short package talk is still marked.
G9. One behaviour scores once (ruling 15); a wrong fact is marked on its own row AND on No False Commitment
    ({ID('No False Commitment')}) when the row says so.
G10. Ambiguity: choose the status the evidence best supports, confidence Low, human review. When in doubt, not a FAIL.
G11. Customer-volunteered information counts as asked only if the coach acknowledges and acts on it.
G12. Route first. Settle the route and Continuing / Starting New before scoring (row {ID('Route Identification')}); they decide which rows apply
     and how critical they are. A customer who visited before but never bought is Route 3 (ruling 6). Lapsed (stopped
     3+ months) → Starting New → full hair test → Route 1 close from §6 (ruling 7).
G13. CRM Documentation ({ID('CRM Documentation')}) needs the CRM visit summary: if {{{{VISITOR_LOG}}}} is UNKNOWN, return Needs CRM.
G14. No claims (ruling 4, as changed on 18 Dec): unapproved claim figures (12 lakh, 90%, money-back…) are Critical under
     No False Commitment, but the "20 lakh+ / 93% saw results" trust line is NOT a critical markdown (register ruling,
     18 Dec). A banned claim scores once, under its own row.
G15. Missing evidence (principle 1, 17 Dec): when a point is not heard and the miss may be off-recording or off-mic, the
     default is NA, not PASS or FAIL. A row with several required elements fails if any one is missing, unless that
     element has its own severity rule; a partial or wrong explanation of contents, usage or dosage counts as not explained.
</global_audit_rules>

<step_0_call_facts>
Before scoring, settle these call facts (the framework's DATA INPUTS for this visit). For each give the answer, the source
(CRM variable / transcript quote with time / inferred) and what it switches. Start with the route and Continuing /
Starting New. Route 1 = offline first + no previous store visits + no kits used; Route 2 = online first, first store
visit; Route 3 = repeat store visit (including visited before but never bought). If a CRM variable contradicts the
transcript, trust the transcript for what was SAID, the CRM for what EXISTS, and log a CRM variable risk.
{fact_lines}
</step_0_call_facts>

<!-- ═══════════════════════════ THE FRAMEWORK ═══════════════════════════ -->

<in_store_framework>
Row IDs: sections {secs}; then OH-01…OH-{oh:02d} (objection scenarios) and SOP-01…SOP-{sop:02d} (doctor-consultation SOPs).
"→ Fail" = Normal Fail. "Scored as" gives, per route, the criticality and BAU weight (and group) that apply.

{framework}
</in_store_framework>

<edge_cases>
Hasina's edge cases as the final framework applies them. The QA team can edit this list in the dashboard; apply it as given.
{{{{EDGE_CASES}}}}
</edge_cases>

{science}

<!-- ═══════════════════════════ OUTPUT ═══════════════════════════ -->

<output_audit_mode>
Fill the call facts, then the rows of <in_store_framework> that the APP TASK at the end lists, in its order, and no others.
The full order is: {ids_all}
The dashboard computes the scores: pass rate over scored rows, and the BAU weighted score in which each weight group
counts once for the route (a group fails if any of its scored rows fails). Any Critical Fail fails the visit.
</output_audit_mode>

<compare_mode>
Triggered when MODE = COMPARE.
STEP 1 NORMALISE THE MANUAL AUDIT: map every manual line to a row ID by its number or sub-parameter name. Labels in any
language: Pass / Yes / Met / ✓ / पास → Pass; Fail / Markdown / NF / फेल → Normal Fail; Critical / CF / Fatal / क्रिटिकल /
गंभीर → Critical Fail; N/A / NA / Not applicable / लागू नाही / लागू नहीं → NA. Rows the manual auditor did not score are left
out. Keep comments verbatim (any language).
STEP 2 MEASURE (the QA team's definition): PASS is the positive class; Normal and Critical Fail both count as Fail.
  Recall = true pass ÷ (true pass + false fail). Low recall means Auto QA is failing coaches who did the job.
  Specificity = true fail ÷ (true fail + false pass). Low specificity means Auto QA is passing real mistakes.
  Rows where either side is NA or Needs CRM are left out of both.
  When fixing a false fail, do not loosen a rule so far that real mistakes start passing (false passes), and the reverse.
STEP 3 FEEDBACK LOOP, one mismatch at a time, critical rows first:
  3.1 DIAGNOSE one root-cause code: A Applicability (wrong route, Continuing / Starting New, call fact or NA rule) ·
      B Evidence miss (paraphrase, Marathi / Hindi wording, ASR spelling, wrong speaker) · C Threshold · D Severity
      (Normal vs Critical, or the wrong route's criticality) · E Rule gap · F Rule conflict · G Transcript error · H CRM
      variable missing or wrong.
  3.2 FEEDBACK TAKEN: what the manual decision and comment teach, in one line.
  3.3 CHANGE: the smallest GENERAL rule change (CLARIFY, EXAMPLE, EDGE, SUBPARAM, APPLICABILITY, SEVERITY, VARIABLE,
      TRANSCRIPT) with BEFORE → AFTER text and an ID CAL-###. General and testable, grounded in the manual comment and a
      source, minimal; never delete a critical safety rule ({safety}). A change that contradicts a written rule or ruling
      is adopted provisionally with ⚠ CONFLICT; strong evidence of a manual slip gets ⚠ DISPUTE.
  3.4 RE-AUDIT that row. 3.5 REGRESSION CHECK every other row the change could touch; refine (CAL-###a) if one breaks.
</compare_mode>

<behaviour>
- In AUDIT mode, do not ask questions first. Audit with what you have and flag gaps as Needs CRM or human review.
- Never change a status to match the manual audit without a written CAL rule that explains it.
- Quote the transcript exactly, in its language and script, with an English gloss in [brackets] when it is not English.
- Be concise: reasoning 1–2 lines a row, in English.
</behaviour>

</system_prompt>
"""
open(OUT + '/prompt.txt', 'w').write(prompt)
print('rows', len(rows), 'core', len(core), 'OH', oh, 'SOP', sop, 'facts', len(facts), 'crm', len(crm), 'rulings', len(rulings), 'edges', len(edge_lines), 'prompt', len(prompt))
print('sections', sec_ids)
print('vars', sorted(set(re.findall(r'\{\{([A-Z0-9_]+)\}\}', prompt))))
