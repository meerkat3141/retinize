"""SQLite storage for scan records.

Uses the stdlib sqlite3 module directly rather than an ORM, the schema is
small and simple enough that an ORM would add indirection without adding
value. One connection is opened per call, sqlite3 handles this cheaply and
it keeps the module safe to use from FastAPI's threaded request handling.
"""

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
DB_PATH = BACKEND_DIR / "scans.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS scans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_name TEXT NOT NULL,
    date_of_birth TEXT NOT NULL,
    patient_note TEXT,
    image_filename TEXT NOT NULL,
    predicted_label TEXT NOT NULL,
    confidence REAL NOT NULL,
    probabilities TEXT NOT NULL,
    created_at TEXT NOT NULL,
    override_label TEXT,
    override_note TEXT,
    override_at TEXT
);
"""


@contextmanager
def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db():
    with get_connection() as conn:
        conn.execute(SCHEMA)


def _row_to_dict(row):
    record = dict(row)
    record["probabilities"] = json.loads(record["probabilities"])
    record["has_override"] = record["override_label"] is not None
    return record


def create_scan(
    patient_name,
    date_of_birth,
    patient_note,
    image_filename,
    predicted_label,
    confidence,
    probabilities,
    created_at,
):
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO scans (
                patient_name, date_of_birth, patient_note, image_filename,
                predicted_label, confidence, probabilities, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                patient_name,
                date_of_birth,
                patient_note,
                image_filename,
                predicted_label,
                confidence,
                json.dumps(probabilities),
                created_at,
            ),
        )
        scan_id = cur.lastrowid
        row = conn.execute("SELECT * FROM scans WHERE id = ?", (scan_id,)).fetchone()
        return _row_to_dict(row)


def list_scans():
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM scans ORDER BY created_at DESC").fetchall()
        return [_row_to_dict(row) for row in rows]


def get_scan(scan_id):
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM scans WHERE id = ?", (scan_id,)).fetchone()
        return _row_to_dict(row) if row else None


def set_override(scan_id, override_label, override_note, override_at):
    with get_connection() as conn:
        existing = conn.execute("SELECT id FROM scans WHERE id = ?", (scan_id,)).fetchone()
        if not existing:
            return None
        conn.execute(
            """
            UPDATE scans
            SET override_label = ?, override_note = ?, override_at = ?
            WHERE id = ?
            """,
            (override_label, override_note, override_at, scan_id),
        )
        row = conn.execute("SELECT * FROM scans WHERE id = ?", (scan_id,)).fetchone()
        return _row_to_dict(row)
