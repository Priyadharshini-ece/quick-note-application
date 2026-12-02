"""Flask backend and REST API for the Quick Note Application."""

from __future__ import annotations

import sqlite3
from typing import Any

from flask import Flask, jsonify, render_template, request

from database import (
    DEFAULT_DB_PATH,
    create_note,
    delete_note,
    get_all_notes,
    init_db,
)

MAX_TITLE_LENGTH = 120
MAX_CONTENT_LENGTH = 5000


def create_app(db_path: str = DEFAULT_DB_PATH) -> Flask:
    """Application factory that initializes the database and registers routes."""
    app = Flask(__name__)
    app.config["DATABASE"] = db_path

    # Ensure database and table exist automatically on startup.
    init_db(app.config["DATABASE"])

    @app.route("/", methods=["GET"])
    def index() -> str:
        """Serve the single-page application."""
        return render_template("index.html")

    @app.route("/api/notes", methods=["GET"])
    def list_notes() -> tuple[Any, int]:
        """Return all saved notes ordered newest first."""
        try:
            notes = get_all_notes(app.config["DATABASE"])
            return jsonify(notes), 200
        except sqlite3.Error:
            app.logger.exception("Database error while fetching notes.")
            return jsonify({"error": "Failed to load notes from the database."}), 500

    @app.route("/api/notes", methods=["POST"])
    def add_note() -> tuple[Any, int]:
        """Validate payload and persist a new note."""
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a valid JSON object."}), 400

        raw_title = payload.get("title", "")
        raw_content = payload.get("content")

        if raw_title is None:
            raw_title = ""
        if not isinstance(raw_title, str):
            return jsonify({"error": "Title must be a text string."}), 400

        if not isinstance(raw_content, str):
            return jsonify({"error": "Note content is required and must be text."}), 400

        title = raw_title.strip()
        content = raw_content.strip()

        if not content:
            return jsonify({"error": "Note content cannot be empty."}), 400

        if len(title) > MAX_TITLE_LENGTH:
            return (
                jsonify(
                    {
                        "error": (
                            f"Title cannot exceed {MAX_TITLE_LENGTH} characters."
                        )
                    }
                ),
                400,
            )

        if len(content) > MAX_CONTENT_LENGTH:
            return (
                jsonify(
                    {
                        "error": (
                            f"Note content cannot exceed {MAX_CONTENT_LENGTH} characters."
                        )
                    }
                ),
                400,
            )

        normalized_title = title if title else None

        try:
            created = create_note(
                title=normalized_title,
                content=content,
                db_path=app.config["DATABASE"],
            )
            return jsonify(created), 201
        except sqlite3.Error:
            app.logger.exception("Database error while creating note.")
            return jsonify({"error": "Failed to save note to the database."}), 500

    @app.route("/api/notes/<int:note_id>", methods=["DELETE"])
    def remove_note(note_id: int) -> tuple[Any, int]:
        """Delete a note by its ID."""
        try:
            deleted = delete_note(note_id, db_path=app.config["DATABASE"])
            if not deleted:
                return jsonify({"error": f"Note with id {note_id} not found."}), 404
            return (
                jsonify(
                    {
                        "message": "Note deleted successfully.",
                        "id": note_id,
                    }
                ),
                200,
            )
        except sqlite3.Error:
            app.logger.exception("Database error while deleting note %s.", note_id)
            return jsonify({"error": "Failed to delete note from the database."}), 500

    @app.errorhandler(404)
    def handle_not_found(error: Any) -> tuple[Any, int]:
        """Return JSON for unknown API endpoints."""
        if request.path.startswith("/api/"):
            return jsonify({"error": "Resource not found."}), 404
        return render_template("index.html"), 404

    @app.errorhandler(405)
    def handle_method_not_allowed(error: Any) -> tuple[Any, int]:
        """Return JSON for unsupported HTTP methods on API routes."""
        if request.path.startswith("/api/"):
            return jsonify({"error": "Method not allowed."}), 405
        return "Method Not Allowed", 405

    @app.errorhandler(500)
    def handle_server_error(error: Any) -> tuple[Any, int]:
        """Return JSON for unexpected errors on API routes."""
        if request.path.startswith("/api/"):
            return jsonify({"error": "An unexpected server error occurred."}), 500
        return "Internal Server Error", 500

    return app


app = create_app()


if __name__ == "__main__":
    app.run(debug=True, port=5000)
