/**
 * Quick Note Application — Frontend Behavior
 * Communicates with the Flask REST API without full page reloads.
 */

(() => {
    "use strict";

    const API_BASE = "/api/notes";
    const MAX_CONTENT_LENGTH = 5000;
    const THEME_STORAGE_KEY = "quick-note-theme";

    // DOM references
    const noteForm = document.getElementById("note-form");
    const titleInput = document.getElementById("note-title");
    const contentInput = document.getElementById("note-content");
    const charCount = document.getElementById("char-count");
    const submitBtn = document.getElementById("submit-btn");
    const submitBtnText = submitBtn.querySelector(".btn-text");
    const formError = document.getElementById("form-error");
    const listError = document.getElementById("list-error");
    const notesGrid = document.getElementById("notes-grid");
    const notesCount = document.getElementById("notes-count");
    const emptyState = document.getElementById("empty-state");
    const loadingState = document.getElementById("loading-state");
    const themeToggle = document.getElementById("theme-toggle");
    const themeLabel = themeToggle.querySelector(".theme-label");

    // Delete confirmation modal references
    const confirmModal = document.getElementById("confirm-modal");
    const confirmDesc = document.getElementById("confirm-modal-desc");
    const confirmCancelBtn = document.getElementById("confirm-cancel-btn");
    const confirmDeleteBtn = document.getElementById("confirm-delete-btn");

    let notes = [];
    let isSubmitting = false;
    let pendingDelete = null; // { id, card, button, title }
    let lastFocusedElement = null;

    /* ----------------------------------------------------------------------
       Theme Management (Light / Dark Mode)
       ---------------------------------------------------------------------- */

    function getPreferredTheme() {
        try {
            const saved = localStorage.getItem(THEME_STORAGE_KEY);
            if (saved === "light" || saved === "dark") {
                return saved;
            }
        } catch {
            // Ignore storage access errors in restricted environments.
        }
        return window.matchMedia &&
            window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light";
    }

    function applyTheme(theme) {
        const isDark = theme === "dark";
        document.documentElement.setAttribute("data-theme", theme);
        themeToggle.setAttribute("aria-pressed", String(isDark));
        themeToggle.setAttribute(
            "aria-label",
            isDark ? "Switch to light mode" : "Switch to dark mode"
        );
        themeLabel.textContent = isDark ? "Light" : "Dark";
    }

    function toggleTheme() {
        const current = document.documentElement.getAttribute("data-theme");
        const next = current === "dark" ? "light" : "dark";
        applyTheme(next);
        try {
            localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
            // Ignore storage write errors.
        }
    }

    /* ----------------------------------------------------------------------
       UI Helpers & Formatting
       ---------------------------------------------------------------------- */

    function showError(element, message) {
        element.textContent = message;
        element.hidden = false;
    }

    function clearError(element) {
        element.textContent = "";
        element.hidden = true;
    }

    function updateCharCount() {
        const length = contentInput.value.length;
        charCount.textContent = `${length} / ${MAX_CONTENT_LENGTH}`;
        charCount.classList.toggle("is-near-limit", length >= MAX_CONTENT_LENGTH - 200);
    }

    function updateCounterAndEmptyState() {
        const count = notes.length;
        notesCount.textContent = count === 1 ? "1 note" : `${count} notes`;
        emptyState.hidden = count > 0;
    }

    function setSubmitting(submitting) {
        isSubmitting = submitting;
        submitBtn.disabled = submitting;
        submitBtn.classList.toggle("is-loading", submitting);
        submitBtnText.textContent = submitting ? "Saving..." : "Add Note";
    }

    function formatDate(timestamp) {
        if (!timestamp) {
            return "Just now";
        }
        // Normalize SQLite 'YYYY-MM-DD HH:MM:SS' if needed.
        const normalized =
            typeof timestamp === "string" && !timestamp.includes("T")
                ? `${timestamp.replace(" ", "T")}Z`
                : timestamp;
        const date = new Date(normalized);
        if (Number.isNaN(date.getTime())) {
            return String(timestamp);
        }
        return new Intl.DateTimeFormat(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
        }).format(date);
    }

    /**
     * Build a note card using DOM APIs and textContent so user data is never
     * parsed as HTML (XSS protection).
     */
    function createNoteCardElement(note, animateEntry = false) {
        const card = document.createElement("article");
        card.className = animateEntry ? "note-card note-enter" : "note-card";
        card.dataset.noteId = String(note.id);

        const header = document.createElement("div");
        header.className = "note-card-header";

        const titleEl = document.createElement("h3");
        const hasTitle = typeof note.title === "string" && note.title.trim().length > 0;
        titleEl.className = hasTitle ? "note-title" : "note-title is-untitled";
        titleEl.textContent = hasTitle ? note.title : "Untitled Note";

        header.appendChild(titleEl);

        const contentEl = document.createElement("p");
        contentEl.className = "note-content";
        contentEl.textContent = note.content;

        const footer = document.createElement("div");
        footer.className = "note-card-footer";

        const dateEl = document.createElement("time");
        dateEl.className = "note-date";
        dateEl.dateTime = note.created_at || "";
        dateEl.textContent = formatDate(note.created_at);

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "delete-btn";
        deleteBtn.setAttribute(
            "aria-label",
            hasTitle ? `Delete note: ${note.title}` : "Delete note"
        );

        const trashSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        trashSvg.setAttribute("width", "14");
        trashSvg.setAttribute("height", "14");
        trashSvg.setAttribute("viewBox", "0 0 24 24");
        trashSvg.setAttribute("fill", "none");
        trashSvg.setAttribute("stroke", "currentColor");
        trashSvg.setAttribute("stroke-width", "2");
        trashSvg.setAttribute("stroke-linecap", "round");
        trashSvg.setAttribute("stroke-linejoin", "round");
        trashSvg.setAttribute("aria-hidden", "true");

        const path1 = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
        path1.setAttribute("points", "3 6 5 6 21 6");
        const path2 = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path2.setAttribute(
            "d",
            "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"
        );
        trashSvg.appendChild(path1);
        trashSvg.appendChild(path2);

        const deleteLabel = document.createElement("span");
        deleteLabel.textContent = "Delete";

        deleteBtn.appendChild(trashSvg);
        deleteBtn.appendChild(deleteLabel);

        deleteBtn.addEventListener("click", () => {
            openDeleteModal(note.id, card, deleteBtn, titleEl.textContent);
        });

        footer.appendChild(dateEl);
        footer.appendChild(deleteBtn);

        card.appendChild(header);
        card.appendChild(contentEl);
        card.appendChild(footer);

        return card;
    }

    function renderNotesList() {
        notesGrid.replaceChildren();
        const fragment = document.createDocumentFragment();
        for (const note of notes) {
            fragment.appendChild(createNoteCardElement(note, false));
        }
        notesGrid.appendChild(fragment);
        updateCounterAndEmptyState();
    }

    /* ----------------------------------------------------------------------
       API Interactions
       ---------------------------------------------------------------------- */

    async function parseJsonSafely(response) {
        try {
            return await response.json();
        } catch {
            return null;
        }
    }

    async function loadNotes() {
        clearError(listError);
        emptyState.hidden = true;
        loadingState.hidden = false;

        try {
            const response = await fetch(API_BASE, {
                headers: { Accept: "application/json" },
            });
            const data = await parseJsonSafely(response);

            if (!response.ok) {
                const msg =
                    (data && data.error) ||
                    `Could not load notes (HTTP ${response.status}).`;
                throw new Error(msg);
            }

            notes = Array.isArray(data) ? data : [];
            renderNotesList();
        } catch (err) {
            const message =
                err instanceof TypeError
                    ? "Unable to reach the server. Please make sure the Flask backend is running."
                    : err.message || "Failed to load notes.";
            showError(listError, message);
            updateCounterAndEmptyState();
        } finally {
            loadingState.hidden = true;
        }
    }

    async function handleFormSubmit(event) {
        event.preventDefault();
        if (isSubmitting) {
            return;
        }

        clearError(formError);
        clearError(listError);
        contentInput.classList.remove("is-invalid");

        const title = titleInput.value.trim();
        const content = contentInput.value.trim();

        if (!content) {
            contentInput.classList.add("is-invalid");
            showError(formError, "Please write some content before adding a note.");
            contentInput.focus();
            return;
        }

        setSubmitting(true);

        try {
            const response = await fetch(API_BASE, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                },
                body: JSON.stringify({ title, content }),
            });

            const data = await parseJsonSafely(response);

            if (!response.ok) {
                const msg =
                    (data && data.error) ||
                    `Failed to save note (HTTP ${response.status}).`;
                throw new Error(msg);
            }

            notes.unshift(data);
            const newCard = createNoteCardElement(data, true);
            notesGrid.prepend(newCard);
            updateCounterAndEmptyState();

            noteForm.reset();
            updateCharCount();
            contentInput.focus();
        } catch (err) {
            const message =
                err instanceof TypeError
                    ? "Unable to reach the server. Check your connection and try again."
                    : err.message || "An error occurred while saving your note.";
            showError(formError, message);
        } finally {
            setSubmitting(false);
        }
    }

    /* ----------------------------------------------------------------------
       Delete Confirmation Modal & Deletion Flow
       ---------------------------------------------------------------------- */

    function openDeleteModal(id, card, button, title) {
        pendingDelete = { id, card, button, title };
        lastFocusedElement = document.activeElement;
        confirmDesc.textContent = `Delete "${title}"? This action cannot be undone.`;
        confirmDeleteBtn.disabled = false;
        confirmDeleteBtn.textContent = "Delete Note";
        confirmModal.hidden = false;
        confirmCancelBtn.focus();
    }

    function closeDeleteModal() {
        confirmModal.hidden = true;
        pendingDelete = null;
        if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
            lastFocusedElement.focus();
        }
        lastFocusedElement = null;
    }

    async function confirmDelete() {
        if (!pendingDelete) {
            return;
        }

        const { id, card, button } = pendingDelete;
        clearError(listError);
        confirmDeleteBtn.disabled = true;
        confirmDeleteBtn.textContent = "Deleting...";
        button.disabled = true;

        try {
            const response = await fetch(`${API_BASE}/${encodeURIComponent(id)}`, {
                method: "DELETE",
                headers: { Accept: "application/json" },
            });
            const data = await parseJsonSafely(response);

            if (!response.ok) {
                const msg =
                    (data && data.error) ||
                    `Failed to delete note (HTTP ${response.status}).`;
                throw new Error(msg);
            }

            closeDeleteModal();

            notes = notes.filter((note) => note.id !== id);
            card.classList.add("note-exit");
            card.addEventListener(
                "animationend",
                () => {
                    card.remove();
                    updateCounterAndEmptyState();
                },
                { once: true }
            );

            // Fallback removal if reduced-motion or animationend does not fire.
            setTimeout(() => {
                if (card.isConnected) {
                    card.remove();
                    updateCounterAndEmptyState();
                }
            }, 300);
        } catch (err) {
            closeDeleteModal();
            button.disabled = false;
            const message =
                err instanceof TypeError
                    ? "Unable to reach the server. Could not delete the note."
                    : err.message || "Failed to delete note.";
            showError(listError, message);
        }
    }

    /* ----------------------------------------------------------------------
       Event Listeners & Initialization
       ---------------------------------------------------------------------- */

    function handleShortcutSubmit(event) {
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            noteForm.requestSubmit();
        }
    }

    function init() {
        applyTheme(getPreferredTheme());
        updateCharCount();

        themeToggle.addEventListener("click", toggleTheme);
        noteForm.addEventListener("submit", handleFormSubmit);
        titleInput.addEventListener("keydown", handleShortcutSubmit);
        contentInput.addEventListener("keydown", handleShortcutSubmit);

        contentInput.addEventListener("input", () => {
            updateCharCount();
            if (contentInput.value.trim()) {
                contentInput.classList.remove("is-invalid");
                clearError(formError);
            }
        });

        confirmCancelBtn.addEventListener("click", closeDeleteModal);
        confirmDeleteBtn.addEventListener("click", confirmDelete);
        confirmModal.addEventListener("click", (event) => {
            if (event.target === confirmModal) {
                closeDeleteModal();
            }
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && !confirmModal.hidden) {
                closeDeleteModal();
            }
        });

        loadNotes();
    }

    document.addEventListener("DOMContentLoaded", init);
})();
