// home.js - home page: hero search + featured listings.
// Load after auth.js, opportunities.js and nav.js:
//   <script src="auth.js"></script><script src="opportunities.js"></script>
//   <script src="nav.js"></script><script src="home.js"></script>

// ---------- Hero search: send the visitor to find.html?q=... ----------
(function () {
    const input = document.querySelector(".search-input");
    const button = document.querySelector(".search-button");
    if (!input || !button) return;

    function go() {
        const q = input.value.trim();
        window.location.href = "find.html" + (q ? "?q=" + encodeURIComponent(q) : "");
    }

    button.addEventListener("click", go);
    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") go();
    });
})();

// ---------- Featured listings (your original card design) ----------
// Shows the 3 newest approved, still-open listings (or a short message when there are none yet).
(function () {
    const list = document.getElementById("featuredList");
    if (!list || typeof getApprovedOpportunities !== "function") return;

    const now = new Date();
    const today =
        now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");

    const latest = getApprovedOpportunities()
        .filter((o) => o.deadline >= today)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 3);

    const empty = document.getElementById("featuredEmpty");
    if (empty) empty.hidden = latest.length > 0;
    if (!latest.length) return;

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text; // textContent: safe for user-entered data
        return node;
    }

    function card(opp) {
        return opportunityCard(opp);
    }

    list.replaceChildren(...latest.map(card));
})();

// ---------- Live numbers in the About section ----------
// Opportunities = published (approved) listings. Organizations = verified organizations.
// States = different states that have at least one published listing.
(function liveStats() {
    const listingsEl = document.getElementById("statListings");
    const orgsEl = document.getElementById("statOrgs");
    const statesEl = document.getElementById("statStates");
    if (!listingsEl || typeof getApprovedOpportunities !== "function") return;

    const approved = getApprovedOpportunities();
    const orgs = getUsers().filter((u) => u.role === "organization" && u.orgStatus === "verified").length;
    const states = new Set(approved.map((o) => o.location).filter(Boolean)).size;

    // counts up from 0 so the change is visible (skipped if the person prefers less motion)
    function countUp(node, target) {
        if (!target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            node.textContent = target;
            return;
        }
        const steps = Math.min(target, 30);
        let i = 0;
        const timer = setInterval(() => {
            i++;
            node.textContent = Math.round((target * i) / steps);
            if (i >= steps) clearInterval(timer);
        }, 30);
    }

    countUp(listingsEl, approved.length);
    countUp(orgsEl, orgs);
    countUp(statesEl, states);
})();

// ---------- Hide "Get Started" once the visitor is logged in ----------
(function () {
    const buttons = document.querySelector(".hero-buttons");
    if (!buttons) return;
    buttons.hidden = !!getCurrentAccount();
})();