

(function () {
    const KEY = "studenthub_theme";

    function stored() {
        try {
            return localStorage.getItem(KEY);
        } catch (err) {
            return null; // private window or blocked storage
        }
    }

    function systemPrefersDark() {
        return Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    }

    function current() {
        return stored() || (systemPrefersDark() ? "dark" : "light");
    }

    function apply(theme) {
        document.documentElement.setAttribute("data-theme", theme);
    }

    apply(current());

    const MOON =
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    const SUN =
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';

    function paint(button) {
        const dark = document.documentElement.getAttribute("data-theme") === "dark";
        button.innerHTML = (dark ? SUN : MOON) + '<span class="theme-label">' + (dark ? "Light mode" : "Dark mode") + "</span>";
        button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
        button.setAttribute("aria-pressed", dark);
    }

    document.addEventListener("DOMContentLoaded", () => {
        const button = document.createElement("button");
        button.type = "button";
        button.id = "themeToggle";
        button.className = "theme-toggle";
        paint(button);

        button.addEventListener("click", () => {
            const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
            apply(next);
            try {
                localStorage.setItem(KEY, next);
            } catch (err) {
                /* can't remember it, but it still changes for this visit */
            }
            paint(button);
        });

        document.body.append(button); // fixed in the bottom right corner (see styles.css)
    });

    // follow the device setting live, unless the person already chose
    if (window.matchMedia) {
        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
            if (!stored()) {
                apply(current());
                const b = document.getElementById("themeToggle");
                if (b) paint(b);
            }
        });
    }
})();