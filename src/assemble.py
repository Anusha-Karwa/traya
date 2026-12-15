"""Builds app/index.html from the pieces in src/.

usage: python3 src/assemble.py            (run from the repository root)
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'

head = (SRC / 'head.html').read_text().rstrip('\n')
assert head.rstrip().endswith('<body>'), head[-80:]
head = head.replace('<title>Presale Auto-QA console</title>', '<title>Presale Auto-QA dashboard</title>')
i = head.index('<meta name="claude:search" content="')
j = head.index('">', i)
head = head[:i] + ('<meta name="claude:search" content="A QA dashboard that fills Traya\'s final in-store Auto-QA framework '
                   '(Routes 1–3, BAU weightage) from a consultation transcript in Hindi, Marathi or English, a prompt and CRM variables, '
                   'then compares the filled rubric with the manual auditor\'s answers and runs a feedback loop that shows what was leaking '
                   'and which condition was fixed, until the answers match. Also called an auto QA scorecard or calibration log.') + head[j:]
# Devanagari font for Hindi and Marathi text
head = head.replace('family=Space+Grotesk:wght@500;600&family=Inter:wght@400;500;600',
                    'family=Space+Grotesk:wght@500;600&family=Inter:wght@400;500;600&family=Noto+Sans+Devanagari:wght@400;500;600')
head = (head.replace("Inter,system-ui,sans-serif", "Inter,'Noto Sans Devanagari',system-ui,sans-serif")
            .replace("font:16px/1.4 Inter,sans-serif", "font:16px/1.4 Inter,'Noto Sans Devanagari',sans-serif")
            .replace("font-family:ui-monospace,Menlo,monospace", "font-family:ui-monospace,Menlo,'Noto Sans Devanagari',monospace"))
assert head.count('</style>') == 1
head = head.replace('</style>', (SRC / 'extra.css').read_text() + '</style>')

js = (SRC / 'app.js').read_text().replace('/*TLOAD*/', (SRC / 'transcript-loader.js').read_text())
html = head + '\n' + (SRC / 'body.html').read_text() + '\n<script>\n' + js + '\n</script>\n</body></html>\n'
(ROOT / 'app' / 'index.html').write_text(html)
print('wrote app/index.html,', len(html), 'characters')
