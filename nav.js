// nav.js - navbar behaviour (hamburger, active link, shadow, hide Login/SignUp when logged in)
// Load after auth.js on every page that has the navbar:
//   <script src="auth.js"></script>
//   <script src="nav.js"></script>

const hamburger = document.getElementById("hamburger");
const navMenu = document.getElementById("navMenu");
const navAuth = document.getElementById("navAuth");
const navBar = document.querySelector("body > nav");
const MOBILE_WIDTH = 1100; // must match the breakpoint in nav.css

// ---------- Organizations get an "Applicants" link (with the number of new applications) ----------
let applicantsBadge = null;
(function addApplicantsLink() {
    if (typeof getCurrentAccount !== "function") return;
    const account = getCurrentAccount();
    if (!account || account.role !== "organization") return;

    const links = document.querySelector(".nav-links");
    if (!links) return;

    const a = document.createElement("a");
    a.href = "applicants.html";
    a.textContent = "Applicants";
    applicantsBadge = document.createElement("span");
    applicantsBadge.className = "saved-badge";
    applicantsBadge.hidden = true;
    a.append(applicantsBadge);

    // place it right after "Post Opportunities" (or at the end)
    const post = links.querySelector('a[href="postopportunities.html"]');
    if (post) post.after(a);
    else links.append(a);
})();

// Number of applications still marked "New" for this organization's listings
function updateNavBadges() {
    if (!applicantsBadge || typeof getApplications !== "function") return;
    const account = getCurrentAccount();
    const mine = getOpportunities().filter((o) => o.postedBy === account.email).map((o) => Number(o.id));
    const fresh = getApplications().filter(
        (x) => mine.includes(Number(x.oppId)) && (x.status || "submitted") === "submitted"
    ).length;
    applicantsBadge.textContent = fresh > 99 ? "99+" : fresh;
    applicantsBadge.hidden = fresh === 0;
}

// ---------- Hamburger menu ----------
function setMenu(open) {
    navMenu.classList.toggle("open", open);
    hamburger.classList.toggle("open", open);
    hamburger.setAttribute("aria-expanded", open);
}

if (hamburger && navMenu) {
    hamburger.addEventListener("click", () => {
        setMenu(!navMenu.classList.contains("open"));
    });

    // close after tapping a link
    navMenu.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => setMenu(false));
    });

    // close when tapping outside the navbar, or pressing Escape
    document.addEventListener("click", (e) => {
        if (navBar && !navBar.contains(e.target)) setMenu(false);
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") setMenu(false);
    });

    // reset if the screen is resized back to desktop
    window.addEventListener("resize", () => {
        if (window.innerWidth > MOBILE_WIDTH) setMenu(false);
    });
}

// ---------- Highlight the page you are on ----------
(function markActiveLink() {
    const file = (path) => path.split("/").pop() || "index.html";
    const currentFile = file(window.location.pathname);
    const currentHash = window.location.hash;

    document.querySelectorAll(".nav-links a").forEach((link) => {
        const url = new URL(link.href, window.location.href);
        const sameFile = file(url.pathname) === currentFile;
        // links with a #section only count when that section is in the address
        const active = sameFile && (url.hash ? url.hash === currentHash : !currentHash);
        if (active) link.setAttribute("aria-current", "page");
    });
})();

// ---------- Clicking the logo goes home ----------
const logo = document.querySelector("nav .logo");
if (logo) {
    logo.addEventListener("click", () => {
        window.location.href = "index.html";
    });
}

// ---------- Shadow under the navbar once the page scrolls ----------
if (navBar) {
    const updateShadow = () => navBar.classList.toggle("scrolled", window.scrollY > 8);
    window.addEventListener("scroll", updateShadow, { passive: true });
    updateShadow();
}

// ---------- Logged in: Login/SignUp become a profile button ----------
if (navAuth && typeof getCurrentUser === "function" && getCurrentUser()) {
    const account = (typeof getCurrentAccount === "function" && getCurrentAccount()) || getCurrentUser();
    const fullName = account.fullName || "Profile";

    const chip = document.createElement("a");
    chip.className = "nav-profile";
    chip.href = "profile.html";
    chip.setAttribute("aria-label", "My profile");
    if (window.location.pathname.split("/").pop() === "profile.html") chip.setAttribute("aria-current", "page");

    const avatar = document.createElement("span");
    avatar.className = "nav-avatar";
    avatar.textContent = fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

    const label = document.createElement("span");
    label.className = "nav-profile-name";
    label.textContent = fullName.split(/\s+/)[0]; // textContent: safe

    chip.append(avatar, label);
    navAuth.replaceChildren(chip);
    navAuth.classList.add("signed-in");
}

// ---------- Number of saved opportunities, shown on the "Saved" link ----------
(function savedBadge() {
    const link = document.querySelector('.nav-links a[href="saved.html"]');
    if (!link || typeof getSavedIds !== "function") return;

    const badge = document.createElement("span");
    badge.className = "saved-badge";
    badge.hidden = true;
    link.append(badge);

    function update() {
        let ids = getSavedIds(); // [] when nobody is logged in
        // only count listings that still exist (same ones the Saved page shows)
        if (typeof getOpportunities === "function") {
            const existing = getOpportunities().map((o) => Number(o.id));
            ids = ids.filter((id) => existing.includes(Number(id)));
        }
        badge.textContent = ids.length > 99 ? "99+" : ids.length;
        badge.hidden = ids.length === 0;
        link.setAttribute("aria-label", ids.length ? "Saved, " + ids.length + " saved" : "Saved");
    }

    update();
    document.addEventListener("saved-changed", update); // saved or removed on this page
    window.addEventListener("storage", update); // saved or removed in another tab
})();

updateNavBadges();
window.addEventListener("storage", updateNavBadges); // an application arrives from another tab