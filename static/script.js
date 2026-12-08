// TalentLens AI frontend. Talks to POST /analyze (fields: resumes, jd, domain) - backend JSON unchanged.
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ic = (n, c = "") => `<svg class="ic ${c}"><use href="#i-${n}"/></svg>`;
const tone = n => n >= 80 ? "good" : n >= 60 ? "warn" : "bad";
const label = n => n >= 80 ? "Excellent match" : n >= 60 ? "Good potential" : "Needs improvement";
const fmtSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";

const SAMPLES = {
  Healthcare: "Hiring a Resident Medical Officer (MBBS, valid NMC registration). Responsibilities: patient care, diagnosis, emergency and ICU management, prescription, ward rounds, and clinical documentation. BLS and ACLS certification required. Experience in a multi-specialty hospital preferred.",
  Culinary: "Seeking an Executive Sous Chef for a 5-star hotel. Must have strong kitchen and brigade management, menu planning, food cost control, inventory, plating, continental and Indian cuisine. HACCP and FSSAI certification mandatory. IHM or BHM degree preferred.",
  Finance: "Looking for a Financial Analyst / Auditor. Skills: financial modeling, Excel, Tally, SAP, valuation, budgeting, audit, taxation, GST, IFRS, reconciliation and financial reporting. Chartered Accountant, CFA or ACCA preferred. Bloomberg experience is a plus.",
  Software: "Hiring a Software Engineer with strong Python, Java, SQL and data structures. Experience with React, Node.js, REST API, Flask or Django, Git, Docker and AWS. Knowledge of machine learning and Linux is a plus. Projects and GitHub profile required."
};
let files = [], results = [], sel = 0, tab = "score";

/* ---------- toasts ---------- */
function toast(msg, type = "info", ms = 4500) {
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.innerHTML = ic(type === "error" ? "alert" : type === "success" ? "check" : "info") + `<span>${esc(msg)}</span>`;
  $("#toasts").appendChild(t);
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 300); }, ms);
}

/* ---------- upload zone + file chips ---------- */
function addFiles(list) {
  [...list].forEach(f => {
    const ext = f.name.split(".").pop().toLowerCase();
    if (!["pdf", "docx"].includes(ext)) return toast(`${f.name}: unsupported type. Only PDF and DOCX allowed.`, "error");
    if (files.some(x => x.name === f.name && x.size === f.size)) return toast(`${f.name} is already added.`, "info");
    files.push(f);
  });
  renderChips();
}
function renderChips() {
  $("#chips").innerHTML = files.map((f, i) => {
    const ext = f.name.split(".").pop().toLowerCase();
    return `<div class="fchip"><span class="fi ${ext}">${ic("file")}</span><div class="nm"><b title="${esc(f.name)}">${esc(f.name)}</b><small>${ext.toUpperCase()} · ${fmtSize(f.size)}</small></div>
      <button class="rm" data-i="${i}" aria-label="Remove ${esc(f.name)}">${ic("x", "")}</button></div>`;
  }).join("");
}
const drop = $("#drop");
drop.onclick = () => $("#file").click();
drop.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#file").click(); } };
$("#file").onchange = e => { addFiles(e.target.files); e.target.value = ""; };
["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => addFiles(e.dataTransfer.files));
$("#chips").onclick = e => { const b = e.target.closest(".rm"); if (b) { files.splice(+b.dataset.i, 1); renderChips(); } };

/* ---------- JD box ---------- */
const jd = $("#jd");
const updateCount = () => $("#count").textContent = `${jd.value.length} / 5000`;
jd.oninput = updateCount;
document.querySelectorAll(".chip-btn").forEach(b => b.onclick = () => { jd.value = SAMPLES[b.dataset.s]; updateCount(); toast(`${b.dataset.s} sample JD loaded.`, "success", 2200); });

/* ---------- analyze ---------- */
function setLoading(on) {
  $("#go").disabled = on; $("#go").classList.toggle("loading", on);
  $("#go").closest(".control").classList.toggle("loading", on);
  $("#go-t").textContent = on ? "Analyzing resumes..." : "Analyze & Rank Resumes";
  if (on) $("#stage").innerHTML = `<div class="skel"></div><div class="skel" style="height:120px"></div><div class="skel" style="height:320px"></div>`;
}
$("#go").onclick = async () => {
  if (!files.length) return toast("Add at least one PDF or DOCX resume first.", "error");
  setLoading(true);
  const fd = new FormData();
  files.forEach(f => fd.append("resumes", f));
  fd.append("jd", jd.value); fd.append("domain", $("#domain").value);
  try {
    const res = await fetch("/analyze", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Server error");
    (data.errors || []).forEach(e => toast(`${e.file}: ${e.message}`, "error", 8000));
    if (data.results.length) { results = data.results; sel = 0; tab = "score"; toast(`${results.length} resume${results.length > 1 ? "s" : ""} analyzed and ranked.`, "success"); }
  } catch (e) { toast(e.message || "Could not reach the server.", "error"); }
  finally { setLoading(false); render(); }
};
$("#clear").onclick = () => {
  files = []; results = []; jd.value = ""; $("#domain").value = ""; updateCount(); renderChips(); render(); toast("Ready for a new scan.", "info", 2000);
};

/* ---------- rendering ---------- */
const render = () => { results.length ? renderResults() : renderEmpty(); animate(); };
function animate() {   // two frames so CSS transitions run from 0
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.querySelectorAll("[data-w]").forEach(e => e.style.width = e.dataset.w + "%");
    document.querySelectorAll("[data-off]").forEach(e => e.style.strokeDashoffset = e.dataset.off);
  }));
}
function renderEmpty() {
  const steps = [["upload", "Upload Resumes", "Drop one or many PDF / DOCX files. Tables and paragraphs are both read."],
                 ["layers", "Auto-Detect Domain", "TF-IDF + keyword scoring finds the candidate's industry and seniority."],
                 ["trophy", "Get Ranked Insights", "Score out of 100, roles, employers and improvement tips per candidate."]];
  $("#stage").innerHTML = `<div class="card welcome fade"><h2>Welcome to TalentLens AI</h2><p>Screen resumes across 10+ industries in three simple steps.</p>
    <div class="steps">${steps.map((s, i) => `<div class="step"><span class="n">0${i + 1}</span><div class="si">${ic(s[0])}</div><b>${s[1]}</b><p>${s[2]}</p></div>`).join("")}</div></div>`;
}
function ring(score, size = 84, sw = 8) {
  const r = (size - sw) / 2, C = 2 * Math.PI * r;
  return `<div class="ring ${tone(score)}" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}"><circle class="bg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${sw}"/>
    <circle class="fg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${sw}" stroke="currentColor" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-off="${C * (1 - score / 100)}"/></svg><b>${score}</b></div>`;
}
const bar = (pct, t) => `<div class="bar"><i class="${t}" data-w="${Math.min(100, pct)}"></i></div>`;

function renderResults() {
  const scores = results.map(r => r.score), avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  const counts = {}; results.forEach(r => counts[r.domain] = (counts[r.domain] || 0) + 1);
  const doms = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const kpi = (i, l, v, sub, cls = "") => `<div class="card kpi">${`<div class="ki">${ic(i)}</div>`}<div><small>${l}</small><b class="${cls}">${v}</b><span class="sub">${sub}</span></div></div>`;
  $("#stage").innerHTML = `<div class="kpis fade">
      ${kpi("users", "Resumes Screened", results.length, "this scan")}
      ${kpi("trophy", "Top Score", results[0].score, esc(results[0].contact.name || results[0].filename), tone(results[0].score))}
      ${kpi("chart", "Average Score", avg, "across all candidates", tone(avg))}
      ${kpi("tag", "Detected Domain", esc(doms[0]), doms.length > 1 ? `+${doms.length - 1} more industr${doms.length > 2 ? "ies" : "y"}` : "single industry", "txt")}</div>
    <div class="card panel fade"><h3>${ic("trophy")}Ranked Leaderboard <span class="pill">click a candidate to inspect</span></h3><div id="board"></div></div>
    <div id="detail" class="card panel fade"></div>`;
  renderBoard(); renderDetail();
}
function renderBoard() {
  $("#board").innerHTML = results.map((r, i) => `<div class="lrow ${i === sel ? "active" : ""}" data-i="${i}">
    <span class="medal ${r.rank <= 3 ? "m" + r.rank : ""}">#${r.rank}</span>
    <div class="who"><b>${esc(r.contact.name || r.filename)}</b><small>${esc(r.filename)}</small></div>
    <span class="pill">${esc(r.domain)}</span>
    <div class="sbar"><div class="num ${tone(r.score)}">${r.score}<small style="color:var(--soft);font-weight:600">/100</small></div>${bar(r.score, tone(r.score))}</div></div>`).join("");
}
$("#stage").onclick = e => {
  const row = e.target.closest(".lrow"), tb = e.target.closest(".tab"), tip = e.target.closest(".tip");
  if (row) { sel = +row.dataset.i; tab = "score"; renderBoard(); renderDetail(); animate(); $("#detail").scrollIntoView({ behavior: "smooth", block: "nearest" }); }
  if (tb) { tab = tb.dataset.t; renderDetail(); animate(); }
  if (tip) tip.classList.toggle("done");
};
const TABS = [["score", "chart", "Score Breakdown"], ["skills", "tag", "Skills & Credentials"], ["roles", "briefcase", "Job Roles"], ["emp", "building", "Employers"], ["tips", "check", "Improvement Tips"]];
function renderDetail() {
  const r = results[sel], t = tone(r.score);
  const head = `<div class="dhead">${ring(r.score)}<div style="flex:1;min-width:200px"><h2>${esc(r.contact.name || r.filename)}</h2>
      <div class="meta">${esc(r.contact.email || "no email")} · ${esc(r.contact.phone || "no phone")} · ${esc(r.level)} · ${r.word_count} words</div>
      <span class="pill">${esc(r.domain)} · ${r.confidence}% confidence</span> ${r.secondary_domain ? `<span class="pill sec">+ ${esc(r.secondary_domain)}</span>` : ""}</div>
      <div class="${t}" style="font-weight:800">${label(r.score)}</div></div>
    <div class="tabs">${TABS.map(x => `<button class="tab ${tab === x[0] ? "on" : ""}" data-t="${x[0]}">${ic(x[1])}${x[2]}</button>`).join("")}</div>`;
  $("#detail").innerHTML = head + `<div class="fade">${PANELS[tab](r)}</div>`;
}
const li = a => a.length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<span style="color:var(--soft)">Nothing to report</span>`;
const tags = (a, c = "") => a.length ? a.map(x => `<span class="tag ${c}">${esc(x)}</span>`).join("") : `<span style="color:var(--soft);font-size:.85rem">None detected</span>`;
const PANELS = {
  score: r => `${Object.entries(r.breakdown).map(([k, [v, m]]) => { const p = m ? v / m * 100 : 0; return `<div class="brow"><div class="t"><span>${esc(k)}</span><span class="${tone(p)}">${v} / ${m}</span></div>${bar(p, tone(p))}</div>`; }).join("")}
    <p style="color:var(--mut);font-size:.82rem">Sections found: ${esc(r.sections.join(", ") || "none")}${r.jd_similarity !== null ? ` · JD similarity: <b>${r.jd_similarity}%</b>` : ""}</p>
    <div class="two"><div class="box g"><h4 class="good">${ic("check")}Strengths</h4>${li(r.strengths)}</div><div class="box r"><h4 class="warn">${ic("alert")}Gaps</h4>${li(r.gaps)}</div></div>`,
  skills: r => `<div class="sub-h">Detected skills</div>${tags(r.skills)}<div class="sub-h">Credentials &amp; licences</div>${tags(r.certs, "c")}<div class="sub-h">Education</div>${tags(r.degrees, "e")}`,
  roles: r => `<div class="cards">${r.roles.map(x => `<div class="icard"><div class="top"><div class="ii">${ic("briefcase")}</div><b>${esc(x.role)}</b></div>
    <div class="fit"><span>Match</span><span class="${tone(x.fit)}">${x.fit}%</span></div>${bar(x.fit, tone(x.fit))}<p>${esc(x.reason)}</p></div>`).join("")}</div>`,
  emp: r => `<div class="cards">${r.employers.map(x => `<div class="icard"><div class="top"><div class="ii">${ic("building")}</div><b>${esc(x.type)}</b></div>${x.examples.split(",").map(e => `<span class="tag e">${esc(e.trim())}</span>`).join("")}</div>`).join("")}</div>`,
  tips: r => `<p style="color:var(--mut);font-size:.82rem;margin-top:0">Click a tip to mark it done.</p>${r.tips.map((x, i) => { const p = i < 2 ? ["high", "High"] : i < 4 ? ["med", "Medium"] : ["low", "Industry tip"];
    return `<div class="tip"><span class="cb">${ic("check")}</span><span class="tx">${esc(x)}</span><span class="prio ${p[0]}">${ic("flag")}${p[1]}</span></div>`; }).join("")}`
};
render();
