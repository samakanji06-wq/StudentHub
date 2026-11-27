// auth.js - shared helpers for signup.js and login.js (StudentHub)
// NOTE: Users are stored in localStorage - fine for a front-end demo only.
// Real apps must authenticate on a server.

const USERS_KEY = "studenthub_users";
const SESSION_KEY = "studenthub_currentUser";
const HOME_PAGE = "index.html"; // where to go after login

function getUsers() {
    try {
        return JSON.parse(localStorage.getItem(USERS_KEY)) || [];
    } catch {
        return [];
    }
}

function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function findUserByEmail(email) {
    return getUsers().find((u) => u.email === email.trim().toLowerCase());
}

async function hashPassword(password) {
    const data = new TextEncoder().encode(password);
    const buffer = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buffer))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ---- Errors (created automatically, no extra HTML needed) ----

function setFieldError(input, message) {
    const group = input.closest(".form-group");
    if (!group) return;
    let error = group.querySelector(".field-error");
    if (!error) {
        error = document.createElement("span");
        error.className = "field-error";
        group.appendChild(error);
    }
    error.textContent = message || "";
    input.classList.toggle("invalid", Boolean(message));
}

function clearErrors(form) {
    form.querySelectorAll(".form-control").forEach((i) => setFieldError(i, ""));
    const terms = form.querySelector(".checkbox .field-error");
    if (terms) terms.textContent = "";
    showFormMessage(form, "", "");
}

// type: "error" | "success" | ""
function showFormMessage(form, text, type) {
    let box = form.querySelector(".form-message");
    if (!box) {
        box = document.createElement("div");
        box.className = "form-message";
        form.querySelector("button[type='submit']").before(box);
    }
    box.textContent = text;
    box.className = "form-message" + (type ? " " + type : "");
}

// Clear a field's error as soon as the user types in it
function clearOnInput(form) {
    form.querySelectorAll(".form-control").forEach((input) => {
        input.addEventListener("input", () => setFieldError(input, ""));
    });
}

// ---- Show / hide password ----

const EYE_OPEN =
    '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>';
const EYE_OFF =
    '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path>' +
    '<path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path>' +
    '<line x1="1" y1="1" x2="23" y2="23"></line>';

function setupPasswordToggles() {
    document.querySelectorAll(".toggle-password").forEach((btn) => {
        btn.addEventListener("click", () => {
            const input = btn.closest(".password-wrapper").querySelector("input");
            const icon = btn.querySelector("svg");
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            if (icon) icon.innerHTML = show ? EYE_OFF : EYE_OPEN;
        });
    });
}

function setLoading(button, loading, loadingText) {
    if (loading) {
        button.dataset.originalText = button.textContent;
        button.textContent = loadingText;
        button.disabled = true;
    } else {
        button.textContent = button.dataset.originalText || button.textContent;
        button.disabled = false;
    }
}
function getCurrentUser() {
    try {
        return (
            JSON.parse(localStorage.getItem(SESSION_KEY)) ||
            JSON.parse(sessionStorage.getItem(SESSION_KEY))
        );
    } catch {
        return null;
    }
}
function getCurrentAccount() {
    const session = getCurrentUser();
    return session ? findUserByEmail(session.email) || null : null;
}
function logout() {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    window.location.href = "login.html";
}