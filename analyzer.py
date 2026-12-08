"""analyzer.py - domain detection, entity extraction, domain-weighted scoring, roles, employers, tips."""
import math
import re
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from domains import DOMAINS

SECTIONS = {"summary": ["summary", "objective", "profile", "about me"], "education": ["education", "academic", "qualification"],
            "skills": ["skills", "competenc", "expertise"],
            "experience": ["experience", "internship", "employment", "work history", "clinical", "training", "project", "rotation"],
            "certifications": ["certification", "licen", "registration", "achievement"],
            "publications": ["publication", "research"]}
CORE = ["summary", "education", "skills", "experience"]
VERBS = ["developed", "built", "led", "managed", "implemented", "designed", "created", "improved", "reduced", "increased",
         "achieved", "trained", "supervised", "audited", "prepared", "launched", "treated", "conducted", "negotiated", "optimized"]
PASSIVE = ["responsible for", "worked on", "helped with", "involved in", "duties included"]
DEGREE_RE = (r"\b(mbbs|bds|bams|b\.?\s?pharm|m\.?\s?pharm|b\.?\s?tech|m\.?\s?tech|b\.?\s?e\b|mba|bba|b\.?\s?com|m\.?\s?com|"
             r"b\.?\s?sc|m\.?\s?sc|llb|llm|b\.?\s?ed|m\.?\s?ed|ph\.?d|b\.?\s?arch|bhm|ca\b|diploma|bachelor|master)")


def has(text, term):
    """Whole-word match so 'java' doesn't match 'javascript'."""
    return re.search(r"(?<![\w+#.])" + re.escape(term) + r"(?![\w+#])", text) is not None


def find(text, vocab):
    t = text.lower()
    return [v for v in vocab if has(t, v)]


def contact_info(text):
    email = re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", text)
    phone = re.search(r"(\+?\d[\d\s-]{8,13}\d)", text)
    name = next((l.strip().title() for l in text.splitlines()[:5]
                 if 2 <= len(l.split()) <= 4 and all(w.replace(".", "").isalpha() for w in l.split())), None)
    return {"name": name, "email": email.group(0) if email else None, "phone": phone.group(1).strip() if phone else None}


def find_sections(text):
    found = set()
    for line in text.lower().splitlines():
        if len(line) < 40:
            found |= {s for s, keys in SECTIONS.items() if any(k in line for k in keys)}
    return found


# ---------- 1. Domain detection ----------
def detect_domains(text):
    """Final = 0.6 * share of weighted keyword hits + 0.4 * share of TF-IDF cosine similarity."""
    names = list(DOMAINS)
    hits = {n: (find(text, DOMAINS[n]["skills"]), find(text, DOMAINS[n]["certs"])) for n in names}
    raw = [(len(hits[n][0]) + 2 * len(hits[n][1])) / math.sqrt(len(DOMAINS[n]["skills"]) + len(DOMAINS[n]["certs"])) for n in names]
    docs = [text] + [" ".join(DOMAINS[n]["skills"] + DOMAINS[n]["certs"]) for n in names]
    cos = _cos(docs)
    share = lambda v: [x / (sum(v) or 1) for x in v]
    final = [0.6 * a + 0.4 * b for a, b in zip(share(raw), share(cos))]
    order = sorted(range(len(names)), key=lambda i: final[i], reverse=True)
    top = order[0]
    sec = order[1] if final[order[1]] >= 0.7 * final[top] and len(hits[names[order[1]]][0]) >= 3 else None
    return names[top], (names[sec] if sec is not None else None), round(final[top] * 100)


def _cos(docs):
    m = TfidfVectorizer(stop_words="english", ngram_range=(1, 2)).fit_transform(docs)
    return cosine_similarity(m[0], m[1:])[0]


# ---------- 2. Main analysis ----------
def analyze_resume(filename, text, jd="", domain_override=""):
    low = text.lower()
    words = len(text.split())
    if domain_override in DOMAINS:
        primary, secondary, conf = domain_override, None, 100
    else:
        primary, secondary, conf = detect_domains(text)
    prof = DOMAINS[primary]

    skills, certs = find(text, prof["skills"]), find(text, prof["certs"])
    if secondary:
        skills += [s for s in find(text, DOMAINS[secondary]["skills"]) if s not in skills]
        certs += find(text, DOMAINS[secondary]["certs"])
    degrees = sorted({m.group(0).upper().replace(" ", "") for m in re.finditer(DEGREE_RE, low)})
    sections, contact = find_sections(text), contact_info(text)
    verbs = [v for v in VERBS if has(low, v)]
    passive = [p for p in PASSIVE if p in low]
    metrics = len(re.findall(r"\d+\s?%|\d+\s?\+|\d+\s?x\b|[$₹]\s?\d+|\d+\s?(?:cr|lakh|patients|covers|students|clients|hires)\b", low))
    bullets = [l for l in text.splitlines() if l.strip().startswith(("-", "•", "*")) and len(l) > 25]
    no_num = [b for b in bullets if not re.search(r"\d", b)]
    years = max([int(y) for y in re.findall(r"(\d{1,2})\+?\s*(?:years|yrs)", low)] or [0])
    level = "Entry-level / Fresher" if years == 0 else "Junior" if years <= 3 else "Mid-level" if years <= 7 else "Senior"

    # ---- Score = sum(component fraction x domain weight) ----
    w_sk, w_cr, w_ex, w_al, w_st = prof["weights"]
    jd_terms = find(jd, prof["skills"] + prof["certs"]) if jd else []
    jd_missing = [t for t in jd_terms if t not in low]
    f_sk = (len(jd_terms) - len(jd_missing)) / len(jd_terms) if len(jd_terms) >= 3 else min(len(skills) / 10, 1)
    f_cr = min((len(certs) + 0.5 * len(degrees)) / 3, 1)
    f_ex = 0.4 * min(len(verbs) / 6, 1) + 0.4 * min(metrics / 4, 1) + 0.2 * ("experience" in sections)
    sim = _cos([text, jd])[0] if jd else None
    f_al = min(sim / 0.4, 1) if jd else min(conf / 50, 1)
    f_st = (10 * len(sections & set(CORE)) / 4 + 3 * bool(contact["email"]) + 3 * bool(contact["phone"])
            + (4 if 200 <= words <= 900 else 2 if 100 <= words <= 1200 else 0)) / 20
    parts = [("Domain skills", f_sk, w_sk), ("Credentials & education", f_cr, w_cr), ("Experience & impact", f_ex, w_ex),
             ("JD alignment" if jd else "Domain fit", f_al, w_al), ("Structure", f_st, w_st)]
    breakdown = {n: [round(f * w), w] for n, f, w in parts}
    score = min(100, sum(v[0] for v in breakdown.values()))

    # ---- Roles (domain + seniority) ----
    ranked = sorted(prof["roles"], key=lambda r: len([k for k in r[1] if k in skills + certs]) / len(r[1]), reverse=True)
    roles = []
    for title, keys in ranked[:5]:
        hit = [k for k in keys if k in skills + certs]
        roles.append({"role": ("Senior " + title) if level == "Senior" and not title.startswith("Senior") else title,
                      "fit": int(100 * len(hit) / len(keys)),
                      "reason": f"{len(hit)}/{len(keys)} core signals found ({', '.join(hit) or 'none yet'}); level: {level}."})
    roles = [r for r in roles if r["fit"] > 0][:5] or roles[:3]
    if len(roles) < 3: roles = [{"role": t, "fit": 0, "reason": "Typical role in this domain."} for t, _ in ranked[:3]]

    employers = [{"type": t, "examples": e} for t, e in prof["employers"]]
    if secondary: employers.append({"type": DOMAINS[secondary]["employers"][0][0] + " (secondary)", "examples": DOMAINS[secondary]["employers"][0][1]})

    # ---- Strengths, gaps, tips ----
    strengths, gaps, tips = [], [], []
    if len(skills) >= 8: strengths.append(f"Strong domain vocabulary ({len(skills)} relevant skills).")
    if certs: strengths.append("Credentials found: " + ", ".join(c.upper() for c in certs) + ".")
    if metrics >= 3: strengths.append("Uses measurable results.")
    if len(verbs) >= 5: strengths.append("Good action verbs.")
    if years: strengths.append(f"About {years}+ years of experience mentioned.")
    strengths = strengths or ["Readable resume; few standout strengths detected."]
    missing_certs = [c for c in prof["certs"] if c not in certs][:4]
    if not certs: gaps.append("No domain credentials/licences detected."); tips.append("Add relevant licences/certifications, e.g. " + ", ".join(missing_certs).upper() + ".")
    for s in CORE:
        if s not in sections: gaps.append(f"No clear '{s.title()}' section."); tips.append(f"Add a titled {s.title()} section.")
    if jd_missing: gaps.append("JD terms missing: " + ", ".join(jd_missing) + "."); tips.append("Include JD keywords you genuinely have: " + ", ".join(jd_missing[:6]) + ".")
    if passive: tips.append("Replace passive phrases (" + ", ".join(passive) + ") with action verbs.")
    if no_num and bullets: gaps.append(f"{len(no_num)} of {len(bullets)} bullets lack numbers."); tips.append("Add numbers/outcomes to bullets.")
    if metrics < 3 and not no_num: gaps.append("Few measurable achievements.")
    if not contact["email"] or not contact["phone"]: tips.append("Add professional email and phone.")
    if words < 200: tips.append("Resume is thin; add detail.")
    if words > 900: tips.append("Resume is long; trim to 1-2 pages.")
    tips = tips[:4] + prof["tips"]          # generic fixes first, then industry-specific advice

    return {"filename": filename, "score": score, "breakdown": breakdown, "contact": contact,
            "domain": primary, "secondary_domain": secondary, "confidence": conf, "level": level,
            "skills": skills, "certs": certs, "degrees": degrees, "sections": sorted(sections),
            "word_count": words, "jd_similarity": round(sim * 100) if jd else None,
            "strengths": strengths, "gaps": gaps, "roles": roles, "employers": employers, "tips": tips}
