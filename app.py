"""app.py - Flask entry point for the multi-industry resume screener."""
import os
from flask import Flask, render_template, request, jsonify
from parser import extract_text, ParseError
from analyzer import analyze_resume
from domains import DOMAINS

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 32 * 1024 * 1024


@app.route("/")
def index():
    return render_template("index.html", domains=list(DOMAINS))


@app.route("/analyze", methods=["POST"])
def analyze():
    files = request.files.getlist("resumes")
    jd = request.form.get("jd", "").strip()
    domain = request.form.get("domain", "")            # "" = Auto-Detect
    if not files or all(not f.filename for f in files):
        return jsonify(error="Please upload at least one resume."), 400
    results, errors = [], []
    for f in files:
        try:
            results.append(analyze_resume(f.filename, extract_text(f), jd, domain))
        except ParseError as e:
            errors.append({"file": f.filename, "message": str(e)})
    results.sort(key=lambda r: r["score"], reverse=True)
    for i, r in enumerate(results, 1):
        r["rank"] = i
    return jsonify(results=results, errors=errors)


@app.errorhandler(413)
def too_large(_):
    return jsonify(error="Upload too large (max 32 MB)."), 413


if __name__ == "__main__":
    # Local run: python app.py. In production the server (gunicorn) imports `app` directly.
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0" if "PORT" in os.environ else "127.0.0.1",
            port=port, debug=os.environ.get("FLASK_DEBUG") == "1")
