import csv
import io
import re
from typing import Dict, List, Optional

import openpyxl
from pypdf import PdfReader

# Matches 12-digit numeric UPI UTRs (e.g., 434712345678)
UTR_REGEX = re.compile(r"\b(\d{12})\b")
# Matches INR currency amounts like ₹200, Rs. 200.00, INR 250, or CREDIT followed by rupee glyph/number
AMOUNT_REGEX = re.compile(
    r"(?:₹|INR|Rs\.?)\s*([0-9,]+(?:\.\d{1,2})?)|(?:CREDIT|CR)\s+[^\d\s]?\s*([0-9,]+(?:\.\d{1,2})?)",
    re.IGNORECASE,
)


def _parse_amount(raw: str) -> Optional[float]:
    try:
        cleaned = re.sub(r"[^0-9.]", "", str(raw))
        return float(cleaned) if cleaned else None
    except ValueError:
        return None


def parse_phonepe_or_bank_pdf(
    file_bytes: bytes,
    password: Optional[str] = None,
) -> List[Dict[str, object]]:
    """
    Extract credited 12-digit UPI UTR numbers and amounts from a PhonePe PDF
    or standard Indian bank statement PDF. Ignores DEBIT rows.
    """
    transactions: Dict[str, Dict[str, object]] = {}

   reader = PdfReader(io.BytesIO(file_bytes))
    if reader.is_encrypted:
        if not password or not reader.decrypt(password):
            raise ValueError("PDF is password-protected. Please enter the correct PDF password.")
    full_lines: List[str] = []
    for page in reader.pages:
        text = page.extract_text() or ""
        full_lines.extend(text.splitlines())

    # PhonePe PDFs typically place Date/Party/CREDIT/Amount on the line immediately
    # before or on the same line as the 12-digit UTR No.
    for idx, line in enumerate(full_lines):
        utr_match = UTR_REGEX.search(line)
        if not utr_match:
            continue

        utr = utr_match.group(1)
        window = " ".join(full_lines[max(0, idx - 1) : min(len(full_lines), idx + 2)])
        upper_win = window.upper()

        # Skip outgoing payments
        if "DEBIT" in upper_win and "CREDIT" not in upper_win:
            continue
        if "PAID TO" in upper_win and "RECEIVED FROM" not in upper_win:
            continue

        amount = None
        amt_match = AMOUNT_REGEX.search(window)
        if amt_match:
            raw_amt = amt_match.group(1) or amt_match.group(2)
            amount = _parse_amount(raw_amt)

        transactions[utr] = {
            "utr": utr,
            "amount": amount,
            "rawSnippet": window[:180],
        }

    return list(transactions.values())


def parse_csv_statement(file_bytes: bytes) -> List[Dict[str, object]]:
    """Parse bank or PhonePe Business CSV export for 12-digit UTRs and credit amounts."""
    text = file_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    transactions: Dict[str, Dict[str, object]] = {}

    for row in reader:
        joined = " ".join(str(v) for v in row.values() if v is not None)
        utr_match = UTR_REGEX.search(joined)
        if not utr_match:
            continue
        utr = utr_match.group(1)

        amount = None
        for key, val in row.items():
            if not key or val is None:
                continue
            k = key.lower()
            if any(word in k for word in ("credit", "deposit", "amount", "cr")):
                parsed = _parse_amount(val)
                if parsed and parsed > 0:
                    amount = parsed
                    break

        if "debit" in joined.lower() and amount is None:
            continue

        transactions[utr] = {
            "utr": utr,
            "amount": amount,
            "rawSnippet": joined[:180],
        }

    return list(transactions.values())


def parse_xlsx_statement(file_bytes: bytes) -> List[Dict[str, object]]:
    """Parse bank or PhonePe Business Excel (.xlsx) statement for 12-digit UTRs."""
    wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        return []

    headers = [str(c).strip().lower() if c is not None else "" for c in rows[0]]
    transactions: Dict[str, Dict[str, object]] = {}

    for row in rows[1:]:
        joined = " ".join(str(v) for v in row if v is not None)
        utr_match = UTR_REGEX.search(joined)
        if not utr_match:
            continue
        utr = utr_match.group(1)

        amount = None
        for col_idx, val in enumerate(row):
            if col_idx >= len(headers) or val is None:
                continue
            h = headers[col_idx]
            if any(word in h for word in ("credit", "deposit", "amount", "cr")):
                parsed = _parse_amount(val)
                if parsed and parsed > 0:
                    amount = parsed
                    break

        transactions[utr] = {
            "utr": utr,
            "amount": amount,
            "rawSnippet": joined[:180],
        }

    return list(transactions.values())


def parse_statement_file(
    filename: str,
    file_bytes: bytes,
    password: Optional[str] = None,
) -> List[Dict[str, object]]:
    ext = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    if ext == "pdf":
        return parse_phonepe_or_bank_pdf(file_bytes, password=password)
    if ext == "csv":
        return parse_csv_statement(file_bytes)
    if ext in ("xlsx", "xlsm"):
        return parse_xlsx_statement(file_bytes)
    raise ValueError("Unsupported file format. Please upload a PDF, CSV, or XLSX statement.")
