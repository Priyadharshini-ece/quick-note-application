# Quick Note Application

A clean, responsive single-page note-taking web application built with **HTML5**, **CSS3**, **vanilla JavaScript**, **Python Flask**, and **SQLite**. Notes are created, viewed, and deleted in real time using the Fetch API without full page reloads, and persist locally in an automatically initialized SQLite database.

## Features

- **Single-Page Experience**: Create, view, and delete notes smoothly with zero page reloads.
- **Persistent Storage**: Automatically creates `notes.db` and the `notes` table on first run using Python's built-in `sqlite3` module.
- **Input Validation & Security**: Parameterized SQL queries prevent SQL injection, server-side validation enforces non-empty content and length limits, and DOM rendering uses `textContent` to prevent XSS.
- **Responsive Design**: Adaptive grid layout (1 column on mobile, 2 on tablet, 3 on desktop) with smooth animations and accessible controls.
- **Light & Dark Mode**: Theme toggle in the header that remembers your preference via `localStorage`.
- **Keyboard Shortcut**: Press `Ctrl+Enter` (or `Cmd+Enter` on macOS) inside the form to quickly save a note.
- **Live Note Counter & Empty State**: Displays total saved notes and a friendly prompt when no notes exist.

## Folder Structure

```text
quick-note-app/
├── app.py                  # Flask backend + REST API routes
├── database.py             # SQLite connection and table/CRUD helpers
├── requirements.txt        # Python package dependencies
├── README.md               # Project documentation
├── .gitignore              # Git ignore rules (venv, __pycache__, *.db)
├── templates/
│   └── index.html          # Main single-page application template
└── static/
    ├── css/
    │   └── style.css       # Responsive styling and light/dark themes
    └── js/
        └── script.js       # Frontend state, Fetch API calls, and DOM rendering
```

## Setup & Run Instructions

1. **Navigate to the project directory:**
   ```bash
   cd quick-note-app
   ```

2. **Create and activate a virtual environment:**
   - **Windows (PowerShell):**
     ```powershell
     python -m venv venv
     .\venv\Scripts\Activate.ps1
     ```
   - **Windows (Command Prompt):**
     ```cmd
     python -m venv venv
     venv\Scripts\activate.bat
     ```
   - **macOS / Linux:**
     ```bash
     python3 -m venv venv
     source venv/bin/activate
     ```

3. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

4. **Run the Flask server:**
   ```bash
   python app.py
   ```

5. **Open the app in your browser:**
   Visit [http://127.0.0.1:5000](http://127.0.0.1:5000)

## REST API Documentation

All API endpoints return JSON.

### 1. List All Notes
- **Endpoint:** `GET /api/notes`
- **Description:** Returns all saved notes ordered newest first.
- **Response (`200 OK`):**
  ```json
  [
    {
      "id": 2,
      "title": "Project Ideas",
      "content": "Build a personal knowledge base with tags.",
      "created_at": "2026-12-02T06:05:12Z"
    },
    {
      "id": 1,
      "title": null,
      "content": "Pick up groceries on the way home.",
      "created_at": "2026-12-02T06:01:45Z"
    }
  ]
  ```

### 2. Create a Note
- **Endpoint:** `POST /api/notes`
- **Headers:** `Content-Type: application/json`
- **Request Body:**
  - `title` *(string, optional, max 120 characters)*
  - `content` *(string, required, non-empty after trimming, max 5000 characters)*
  ```json
  {
    "title": "Meeting Notes",
    "content": "Review API endpoints and verify responsive layout."
  }
  ```
- **Response (`201 Created`):**
  ```json
  {
    "id": 3,
    "title": "Meeting Notes",
    "content": "Review API endpoints and verify responsive layout.",
    "created_at": "2026-12-02T06:10:00Z"
  }
  ```
- **Error Response (`400 Bad Request`):**
  ```json
  {
    "error": "Note content cannot be empty."
  }
  ```

### 3. Delete a Note
- **Endpoint:** `DELETE /api/notes/<id>`
- **Description:** Deletes the note matching `<id>`.
- **Response (`200 OK`):**
  ```json
  {
    "message": "Note deleted successfully.",
    "id": 3
  }
  ```
- **Error Response (`404 Not Found`):**
  ```json
  {
    "error": "Note with id 999 not found."
  }
  ```
