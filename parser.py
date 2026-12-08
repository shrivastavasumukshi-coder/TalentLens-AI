"""parser.py - validates files and extracts clean text from PDF / DOCX."""
import io
import re
from pypdf import PdfReader
from docx import Document

ALLOWED = {"pdf", "docx"}


class ParseError(Exception):
    """Raised with a user-friendly message when a file can't be processed."""


def _pdf_text(data: bytes) -> str:
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        raise ParseError("PDF is password protected.")
    return "\n".join((page.extract_text() or "") for page in reader.pages)


def _docx_text(data: bytes) -> str:
    doc = Document(io.BytesIO(data))
    parts = [p.text for p in doc.paragraphs]
    for table in doc.tables:                       # many resumes keep content in tables
        for row in table.rows:
            parts.append(" | ".join(c.text for c in row.cells))
    return "\n".join(parts)


def _clean(text: str) -> str:
    text = text.replace("\u2022", "- ").replace("\xa0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def extract_text(file_storage) -> str:
    name = file_storage.filename or ""
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in ALLOWED:
        raise ParseError("Unsupported file type. Only .pdf and .docx are allowed.")
    data = file_storage.read()
    if not data:
        raise ParseError("File is empty.")
    try:
        text = _pdf_text(data) if ext == "pdf" else _docx_text(data)
    except ParseError:
        raise
    except Exception:
        raise ParseError("Could not read file (it may be corrupted).")
    text = _clean(text)
    if len(text.split()) < 30:
        raise ParseError("No readable text found. The file may be a scanned image (OCR is not supported).")
    return text
