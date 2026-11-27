// find.js - the Find Opportunities page (find.html)
// Load AFTER auth.js and opportunities.js (it uses getApprovedOpportunities):
//   <script src="auth.js"></script>
//   <script src="opportunities.js"></script>
//   <script src="nav.js"></script>
//   <script src="find.js"></script>

function initFind() {
    const list = document.getElementById("oppList");
    if (!list) return; // not the home page

    const noResults = document.getElementById("noResults");
    const stateSel = document.getElementById("state");
    const courseSel = document.getElementById("course");
    const typeSel = document.getElementById("typeFilter"); // optional
    const searchInput = document.querySelector(".search-input");
    const searchBtn = document.querySelector(".search-button");

    // Coming from the home page search (find.html?q=intern): put the words in the box
    const startQuery = new URLSearchParams(window.location.search).get("q");
    if (startQuery && searchInput) searchInput.value = startQuery;

    // Coming from the Companies page (find.html?org=<id>): only that company's listings
    const orgId = new URLSearchParams(window.location.search).get("org");
    const orgOwner = orgId ? getUsers().find((u) => String(u.id) === orgId && u.role === "organization") : null;
    // Student reviews of a company, with a form for students who have applied to it
    function reviewsSection(owner) {
        const box = el("div", "co-card org-header co-reviews");
        box.id = "reviews";

        function draw() {
            box.replaceChildren();
            const rating = orgRating(owner.email);
            const reviews = reviewsFor(owner.email);

            const head = el("div", "rv-head");
            head.append(el("h2", "rv-title", "Student reviews"));
            head.append(
                el(
                    "div",
                    "rv-summary",
                    rating.show
                        ? "★ " + rating.avg.toFixed(1) + " average from " + rating.count + " reviews"
                        : reviews.length
                            ? reviews.length + (reviews.length === 1 ? " review" : " reviews") + " so far. The average shows after " + REVIEW_MIN_SCORE + "."
                            : "No reviews yet."
                )
            );
            box.append(head);

            // ----- the form -----
            const me = getCurrentAccount();
            const form = el("div", "rv-form");
            if (!me) {
                form.append(el("div", "rv-note", "Log in with a student account to review this company."));
            } else if (me.role !== "student") {
                form.append(el("div", "rv-note", me.email === owner.email ? "These are the reviews students wrote about your company. You can reply to each one." : "Only student accounts can write reviews."));
            } else if (!canReviewOrg(me.email, owner.email)) {
                form.append(el("div", "rv-note", "You can review this company after you have applied to one of its opportunities. This keeps reviews honest."));
            } else {
                const mine = reviews.find((r) => r.studentEmail === me.email);
                let chosen = mine ? Number(mine.rating) : 0;
                form.append(el("div", "rv-form-title", mine ? "Your review" : "Write a review"));
                const starRow = el("div", "rv-stars");
                const starBtns = [1, 2, 3, 4, 5].map((n) => {
                    const b = el("button", "rv-star", "★");
                    b.type = "button";
                    b.setAttribute("aria-label", n + " out of 5");
                    b.addEventListener("click", () => {
                        chosen = n;
                        paint();
                    });
                    starRow.append(b);
                    return b;
                });
                function paint() {
                    starBtns.forEach((b, i) => b.classList.toggle("on", i < chosen));
                }
                paint();
                const text = document.createElement("textarea");
                text.className = "form-control";
                text.rows = 3;
                text.maxLength = 600;
                text.placeholder = "What was it like? Communication, supervision, what you learned...";
                text.value = mine ? mine.text : "";
                const msg = el("div", "form-message", "");
                const send = el("button", "co-btn co-btn-view rv-send", mine ? "Update review" : "Post review");
                send.type = "button";
                send.addEventListener("click", () => {
                    if (!chosen) {
                        msg.className = "form-message error";
                        return (msg.textContent = "Choose a star rating first.");
                    }
                    saveReview(owner.email, me, chosen, text.value.trim());
                    draw();
                });
                form.append(starRow, text, msg, send);
                if (mine) {
                    const del = el("button", "rv-delete", "Delete my review");
                    del.type = "button";
                    del.addEventListener("click", () => {
                        if (!confirm("Delete your review?")) return;
                        deleteReview(mine.id);
                        draw();
                    });
                    form.append(del);
                }
            }
            box.append(form);

            // ----- the reviews -----
            reviews.forEach((r) => {
                const item = el("div", "rv-item");
                const top = el("div", "rv-item-top");
                top.append(el("span", "rv-item-stars", starText(r.rating)), el("b", "", shortName(r.studentName)));
                if (internedWith(r.studentEmail, owner.email)) top.append(el("span", "rv-chip", "Interned here"));
                top.append(el("span", "rv-date", new Date(r.createdAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" })));
                item.append(top);
                if (r.text) item.append(el("div", "rv-text", r.text));
                const answer = replyBlock(r, owner.orgName);
                if (answer) item.append(answer);
                // the reviewed company can answer from here
                const viewer = getCurrentAccount();
                if (viewer && viewer.email === owner.email) item.append(replyEditor(r, owner.email, draw));
                box.append(item);
            });
        }
        draw();
        return box;
    }

    if (orgId) {
        if (orgOwner) {
            list.before(companyHeader(orgOwner));
        } else {
            const missing = document.createElement("div");
            missing.className = "org-filter org-header";
            missing.textContent = "That company was not found. ";
            const clear = document.createElement("a");
            clear.href = "find.html";
            clear.textContent = "Show all";
            missing.append(clear);
            list.before(missing);
        }
    }

    // Dropdowns marked data-auto are filled from the listings that exist (state, field of study, type)
    function fillFromData(select, key) {
        if (!select || !select.hasAttribute("data-auto")) return;
        const values = [...new Set(getApprovedOpportunities().map((o) => o[key]).filter((v) => v && v !== "Any"))].sort();
        values.forEach((v) => select.append(new Option(v, v)));
    }
    fillFromData(stateSel, "location");
    fillFromData(courseSel, "course");
    fillFromData(typeSel, "type");

    // Filters carried in the link (from a company card): find.html?org=3&type=SIWES
    const params = new URLSearchParams(window.location.search);
    [[stateSel, "state"], [courseSel, "course"], [typeSel, "type"]].forEach(([sel, key]) => {
        if (sel && params.get(key)) sel.value = params.get(key);
    });

    // The 3 hard-coded sample cards stay as a fallback until a listing is approved
    const sampleCards = Array.from(list.children);

    function today() {
        const d = new Date();
        return (
            d.getFullYear() +
            "-" +
            String(d.getMonth() + 1).padStart(2, "0") +
            "-" +
            String(d.getDate()).padStart(2, "0")
        );
    }

    // The first option of each dropdown ("Select a state", "Any field...") means "no filter"
    function picked(select) {
        return !select || select.selectedIndex <= 0 ? "" : select.value;
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    // Build a card from a listing. textContent only: this text was typed by other people.
    function card(opp) {
        return opportunityCard(opp);
    }

    function matches(opp, f) {
        if (f.state && opp.location !== f.state) return false;
        if (f.course && opp.course !== "Any" && opp.course !== f.course) return false;
        if (f.type && opp.type !== f.type) return false;
        if (f.q) {
            const haystack = [
                opp.title, opp.orgName, opp.description, opp.eligibility,
                opp.course, opp.location, opp.type,
            ].join(" ").toLowerCase();
            // every word typed must appear somewhere
            if (!f.q.split(/\s+/).every((word) => haystack.includes(word))) return false;
        }
        return true;
    }

    function renderOpps() {
        const approved = getApprovedOpportunities();

        // Nothing approved yet: keep the sample cards
        if (!approved.length) {
            list.replaceChildren(...sampleCards);
            noResults.textContent = "There are no open opportunities right now. Please check back soon.";
            noResults.hidden = sampleCards.length > 0;
            return;
        }

        const filters = {
            state: picked(stateSel),
            course: picked(courseSel),
            type: picked(typeSel),
            q: searchInput ? searchInput.value.trim().toLowerCase() : "",
        };

        // Students never see listings whose deadline has passed
        const open = approved
            .filter((o) => o.deadline >= today())
            .filter((o) => !orgId || (orgOwner && o.postedBy === orgOwner.email));
        const shown = open
            .filter((o) => matches(o, filters))
            .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))); // newest first

        list.replaceChildren(...shown.map(card));
        noResults.textContent = open.length
            ? "No opportunities match your search. Try changing the filters."
            : "There are no open opportunities right now. Please check back soon.";
        noResults.hidden = shown.length > 0;
    }


    // ---------- Tabs: Opportunities | Companies ----------
    const header = document.querySelector(".find-header");
    const filtersBox = document.querySelector(".find-filters");
    const coList = document.createElement("div");
    coList.className = "co-list";
    coList.hidden = true;
    const coEmpty = document.createElement("div");
    coEmpty.className = "no-results";
    coEmpty.hidden = true;
    list.after(coList);
    coList.before(coEmpty);
    if (orgOwner) {
        coList.after(reviewsSection(orgOwner));
        if (window.location.hash === "#reviews") setTimeout(() => document.getElementById("reviews").scrollIntoView({ behavior: "smooth" }), 150);
    }

    const tabs = document.createElement("div");
    tabs.className = "find-tabs";
    const tabOpps = el("button", "find-tab", "Opportunities");
    const tabCos = el("button", "find-tab", "Companies");
    [tabOpps, tabCos].forEach((t) => (t.type = "button"));
    tabs.append(tabOpps, tabCos);
    if (header) header.after(tabs);

    let mode = new URLSearchParams(window.location.search).get("tab") === "companies" ? "companies" : "opportunities";

    function setMode(next) {
        mode = next;
        render();
    }
    tabOpps.addEventListener("click", () => setMode("opportunities"));
    tabCos.addEventListener("click", () => setMode("companies"));

    function renderCompanies() {
        const filters = { state: picked(stateSel), course: picked(courseSel), type: picked(typeSel), q: "" };
        const filtering = !!(filters.state || filters.course || filters.type);
        const openNow = getApprovedOpportunities().filter((o) => o.deadline >= today());
        const query = new URLSearchParams();
        Object.entries(filters).forEach(([k, v]) => v && k !== "q" && query.set(k, v));

        const cards = [];
        verifiedCompanies(searchInput ? searchInput.value : "").forEach((user) => {
            if (!filtering) return cards.push(companyCard(user));
            const count = openNow.filter((o) => o.postedBy === user.email && matches(o, filters)).length;
            if (count) cards.push(companyCard(user, { count, params: query.toString() }));
        });
        coList.replaceChildren(...cards);
        coEmpty.textContent = filtering
            ? "No companies have an open opportunity matching those filters."
            : "No companies match your search.";
        coEmpty.hidden = cards.length > 0;
    }

    function render() {
        const companies = mode === "companies";
        tabOpps.classList.toggle("active", !companies);
        tabCos.classList.toggle("active", companies);
        tabOpps.setAttribute("aria-pressed", String(!companies));
        tabCos.setAttribute("aria-pressed", String(companies));
        list.hidden = companies;
        coList.hidden = !companies;
        document.querySelectorAll(".org-header").forEach((b) => (b.hidden = companies));
        if (searchInput) {
            searchInput.placeholder = companies ? "Search by company name or location" : "Search by title, organization or keyword";
        }
        if (companies) {
            noResults.hidden = true;
            renderCompanies();
        } else {
            coEmpty.hidden = true;
            renderOpps();
        }
    }

    [stateSel, courseSel, typeSel].forEach((sel) => sel && sel.addEventListener("change", render));

    if (searchInput) {
        searchInput.addEventListener("input", render);
        searchInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") searchBtn && searchBtn.click();
        });
    }
    if (searchBtn) {
        searchBtn.addEventListener("click", () => {
            render();
            const section = document.getElementById("findopportunities");
            if (section) section.scrollIntoView({ behavior: "smooth" });
        });
    }

    render();
}

document.addEventListener("DOMContentLoaded", initFind);