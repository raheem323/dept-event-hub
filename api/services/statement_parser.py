import csv
import io
import re
import xml.etree.ElementTree as ET
import zipfile
from typing import Dict, List, Optional

UTR_REGEX = re.compile(r"\b(\d{12})\b")


def _parse_amount(raw: str) -> Optional[float]:
    try:
        cleaned = re.sub(r"[^0-9.]", "", str(raw))
        return float(cleaned) if cleaned else None
    except ValueError:
        return None


def parse_csv_statement(file_bytes: bytes) -> List[Dict[str, object]]:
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
            if key and val is not None and any(w in key.lower() for w in ("credit", "deposit", "amount", "cr")):
                parsed = _parse_amount(val)
                if parsed and parsed > 0:
                    amount = parsed
                    break
        if "debit" in joined.lower() and amount is None:
            continue
        transactions[utr] = {"utr": utr, "amount": amount, "rawSnippet": joined[:180]}
    return list(transactions.values())


def parse_xlsx_statement(file_bytes: bytes) -> List[Dict[str, object]]:
    """Parse .xlsx bank statement using built-in zipfile + XML (0 MB external deps)."""
    with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
        shared: List[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root.iter():
                if si.tag.endswith("}si") or si.tag == "si":
                    shared.append("".join(t.text or "" for t in si.iter() if t.tag.endswith("}t") or t.tag == "t"))
        sheet_name = next((n for n in zf.namelist() if n.startswith("xl/worksheets/sheet") and n.endswith(".xml")), None)
        if not sheet_name:
            return []
        sroot = ET.fromstring(zf.read(sheet_name))
        rows: List[List[str]] = []
        for row_el in sroot.iter():
            if row_el.tag.endswith("}row") or row_el.tag == "row":
                vals = []
                for c in row_el:
                    t = c.attrib.get("t", "")
                    v_el = next((ch for ch in c if ch.tag.endswith("}v") or ch.tag == "v"), None)
                    if v_el is None or v_el.text is None:
                        vals.append("")
                    elif t == "s" and v_el.text.isdigit() and int(v_el.text) < len(shared):
                        vals.append(shared[int(v_el.text)])
                    else:
                        vals.append(v_el.text)
                rows.append(vals)

    if not rows:
        return []
    headers = [c.strip().lower() for c in rows[0]]
    transactions: Dict[str, Dict[str, object]] = {}
    for row in rows[1:]:
        joined = " ".join(row)
        utr_match = UTR_REGEX.search(joined)
        if not utr_match:
            continue
        utr = utr_match.group(1)
        amount = None
        for idx, val in enumerate(row):
            if idx < len(headers) and any(w in headers[idx] for w in ("credit", "deposit", "amount", "cr")):
                parsed = _parse_amount(val)
                if parsed and parsed > 0:
                    amount = parsed
                    break
        transactions[utr] = {"utr": utr, "amount": amount, "rawSnippet": joined[:180]}
    return list(transactions.values())


def parse_statement_file(filename: str, file_bytes: bytes, password: Optional[str] = None) -> List[Dict[str, object]]:
    ext = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    if ext == "csv":
        return parse_csv_statement(file_bytes)
    if ext in ("xlsx", "xlsm"):
        return parse_xlsx_statement(file_bytes)
    raise ValueError("Please upload your bank/PhonePe statement in CSV or Excel (.xlsx) format.")
