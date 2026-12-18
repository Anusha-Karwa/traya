"""First-pass text cues: who probably said a transcript line, from its words alone.

Traya in-store consultations (Hindi / Marathi / English mix, Roman script).
Returns a label (Coach / Customer / Unclear) and a 0-1 strength. Claude reviews
these per call and overrides them in the call's review.json; they only seed the
voice profiles and fill in lines nobody reviewed.
"""
import re

COACH = [
    # products, ingredients, process, plans, money, admin
    r"minoxidil", r"shampoo", r"serum", r"\boil\b", r"tablet", r"goli", r"supplement", r"\bkit\b", r"plan",
    r"discount", r"\bemi\b", r"price", r"rupees?", r"percent", r"\bml\b", r"dosage", r"ketoconazole",
    r"biotin", r"bhringraj", r"amla", r"ayurved", r"dermatolog", r"nutrition", r"diet", r"scalp test",
    r"hair test", r"follicle", r"stage", r"root cause", r"shedding", r"regrowth", r"treatment", r"doctor",
    r"consultation", r"refund", r"money back", r"appointment", r"reschedul", r"\bapp\b", r"download",
    r"login", r"order", r"deliver", r"address", r"pin ?code", r"\botp\b", r"qr", r"review", r"referral",
    r"coach", r"traya", r"health tatva", r"gut shuddhi", r"hair ras", r"hair vitamin", r"nasal drop",
    # second-person instructions / explanations
    r"\baapk[oae]\b", r"\btumhala\b", r"\btumcha\b", r"lena hai", r"karna hai", r"lagana hai", r"leni hai",
    r"kar sakte hain", r"le sakte hain", r"dekh sakte", r"bata deta", r"bata doon", r"bataya", r"karenge",
    r"milega", r"mil jayega", r"rahega", r"hum log", r"humare", r"\bamhi\b", r"\bapan\b", r"provide",
    r"dijiye", r"kijiye", r"karo\b", r"\bsir\b",
    # medical / lifestyle questions
    r"\bbp\b", r"diabetes", r"thyroid", r"medicine le", r"chaalu hai na", r"hai na\??$", r"ahe ka", r"nahi na\b",
]
CUSTOMER = [
    r"\bmujhe\b", r"\bmera\b", r"\bmeri\b", r"\bmere\b", r"\bmaine\b", r"\bmala\b", r"\bmajh[aeiy]\b",
    r"\bmaz[aeiy]\b", r"\bmaj[ah]an\b", r"\bmi\b", r"kitna", r"kitne", r"kab tak", r"kaise use", r"mehenga",
    r"soch", r"side effect", r"result", r"guarantee", r"kya hoga", r"main pay", r"main available",
    r"mujhase", r"i am a", r"\bmy\b", r"\bi\b",
]
ACK = {"haan", "ha", "ho", "hmm", "hm", "yes", "okay", "ok", "nahi", "ji", "theek", "hai", "achha", "accha",
       "thik", "right", "sure", "chalega", "thank", "you"}

_c = [re.compile(p) for p in COACH]
_k = [re.compile(p) for p in CUSTOMER]


def score(text, prev_text=""):
    t = " " + text.lower().strip() + " "
    words = re.findall(r"[a-z0-9']+", t)
    c = sum(1 for p in _c if p.search(t))
    k = sum(1.3 for p in _k if p.search(t))
    # short acknowledgement right after a long explanation or a question -> customer
    if words and len(words) <= 3 and all(w in ACK for w in words):
        pq = prev_text.lower().strip()
        if len(pq.split()) >= 8 or pq.endswith(("na", "kya", "?", "hai na", "ahe ka", "theek hai")):
            k += 1.2
    # long lines are usually the coach (the coach does most of the talking)
    if len(words) >= 12:
        c += 0.8
    if c == 0 and k == 0:
        return "Unclear", 0.0
    lab = "Coach" if c > k else "Customer" if k > c else "Unclear"
    strength = abs(c - k) / (c + k + 1.0)
    return lab, round(min(1.0, strength + 0.1 * min(3, max(c, k))), 2)
