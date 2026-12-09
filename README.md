# TalentLens AI – Resume Screener

🚀 **Live Demo:** https://talentlens-ai-zjgh.onrender.com/

An AI-powered resume screening application that analyzes resumes,
detects domains, scores candidates, and suggests improvements.

# TalentLens AI - Multi-Industry Resume Screener

Flask web app that reads PDF/DOCX resumes, auto-detects the candidate's industry (10 domains), scores each resume out of 100,
ranks multiple resumes, and suggests job roles, employers and improvement tips. Runs fully offline - no paid APIs.

## Run locally
```bash
python -m venv venv
venv\Scripts\activate          # Mac/Linux: source venv/bin/activate
pip install -r requirements.txt
python app.py                  # open http://127.0.0.1:5000
```
Requires Python 3.10+.

## Deploy on Render (free)
1. Push this folder to a GitHub repository.
2. On render.com: **New > Web Service** > connect the repo (it reads `render.yaml` automatically).
3. Build: `pip install -r requirements.txt` - Start: `gunicorn app:app --workers 2 --timeout 120`.
4. Open the URL Render gives you. (Free instances sleep after inactivity; the first load may take ~1 minute.)

## Project structure
| File | Purpose |
|---|---|
| `app.py` | Flask routes (`/`, `/analyze`) |
| `parser.py` | PDF / DOCX text extraction + validation |
| `domains.py` | Knowledge base for 10 industries |
| `analyzer.py` | Domain detection, 0-100 scoring, roles, employers, tips |
| `templates/index.html`, `static/` | Frontend (HTML, CSS, vanilla JS) |

## Scoring (0-100)
Domain skills + credentials + experience/impact + JD alignment (TF-IDF cosine) + structure, each multiplied by a per-industry weight (weights sum to 100).
Scanned image-only PDFs are not supported (no OCR).
