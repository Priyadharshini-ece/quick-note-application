"""SQLite database connection and schema/CRUD helpers for Quick Note."""

from __future__ import annotations

import os
import sqlite3
from typing import Any

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB_PATH = os.path.join(BASE_DIR, "notes.db")


def get_db_connection(db_path: str = DEFAULT_DB_PATH) -> sqlite3.Connection:
    """Create and return a SQLite connection configured with dict-like rows."""
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: str = DEFAULT_DB_PATH) -> None:
    """Create the notes database file and table if they do not already exist."""
    conn = get_db_connection(db_path)
    try:
        with conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS notes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT,
                    content TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
    finally:
        conn.close()


def _serialize_note(row: sqlite3.Row) -> dict[str, Any]:
    """Convert a SQLite Row into a JSON-serializable dictionary."""
    created_at = row["created_at"]
    # SQLite CURRENT_TIMESTAMP produces 'YYYY-MM-DD HH:MM:SS' in UTC; normalize to ISO 8601 UTC.
    if isinstance(created_at, str) and "T" not in created_at and len(created_at) == 19:
        created_at = created_at.replace(" ", "T") + "Z"

    return {
        "id": row["id"],
        "title": row["title"],
        "content": row["content"],
        "created_at": created_at,
    }


def get_all_notes(db_path: str = DEFAULT_DB_PATH) -> list[dict[str, Any]]:
    """Return all notes ordered from newest to oldest."""
    conn = get_db_connection(db_path)
    try:
        cursor = conn.execute(
            """
            SELECT id, title, content, created_at
            FROM notes
            ORDER BY created_at DESC, id DESC
            """
        )
        rows = cursor.fetchall()
        return [_serialize_note(row) for row in rows]
    finally:
        conn.close()


def create_note(
    title: str | None,
    content: str,
    db_path: str = DEFAULT_DB_PATH,
) -> dict[str, Any]:
    """Insert a new note and return the created record."""
    conn = get_db_connection(db_path)
    try:
        with conn:
            cursor = conn.execute(
                """
                INSERT INTO notes (title, content)
                VALUES (?, ?)
                """,
                (title, content),
            )
            note_id = cursor.lastrowid

        row = conn.execute(
            """
            SELECT id, title, content, created_at
            FROM notes
            WHERE id = ?
            """,
            (note_id,),
        ).fetchone()
        if row is None:
            raise sqlite3.Error("Failed to retrieve newly created note.")
        return _serialize_note(row)
    finally:
        conn.close()


def delete_note(note_id: int, db_path: str = DEFAULT_DB_PATH) -> bool:
    """Delete a note by ID. Returns True if a row was deleted, False otherwise."""
    conn = get_db_connection(db_path)
    try:
        with conn:
            cursor = conn.execute(
                """
                DELETE FROM notes
                WHERE id = ?
                """,
                (note_id,),
            )
            return cursor.rowcount > 0
    finally:
        conn.close()
