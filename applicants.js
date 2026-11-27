// applicants.js - the page where an organization sees who applied to its listings.
// Load after auth.js, opportunities.js and nav.js:
//   <script src="auth.js"></script><script src="opportunities.js"></script>
//   <script src="nav.js"></script><script src="applicants.js"></script>
//
// Prototype: reads the applications saved in localStorage by apply.js, so this only works in the
// same browser the students applied from. With a backend, these come from the server, and the
// server (not this page) must check that the listing belongs to the logged-in organization.

const PAST_TAB = "past"; // accepted students whose listing has closed (or been removed): the company's past interns

const STATUS_LABELS = {
    submitted: "New",
    shortlisted: "Shortlisted",
    accepted: "Accepted",
    rejected: "Rejected",
};

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text; // textContent: safe for anything students typed
    return node;
}

function linkTo(text, href, className) {
    const a = el("a", className, text);
    a.href = href;
    return a;
}

function showNotice(title, text, actions) {
    const box = document.getElementById("applMessage");
    box.replaceChildren(el("div", "appl-message-title", title), el("div", "appl-message-text", text));
    const row = el("div", "appl-message-actions");
    actions.forEach((a) => row.append(a));
    box.append(row);
    box.hidden = false;
}

function initApplicants() {
    const rootBox = document.getElementById("applRoot");
    if (!rootBox) return;

    // ----- Who is looking at this page? -----
    const account = getCurrentAccount();
    if (!account) {
        return showNotice("Log in to see applicants", "Log in with your organization account to see who applied.", [
            linkTo("Log in", "login.html", "btn btn-primary"),
        ]);
    }
    if (account.role !== "organization") {
        return showNotice("Organizations only", "Only organization accounts have an applicants page.", [
            linkTo("Go to home", "index.html", "btn btn-primary"),
        ]);
    }
    if (account.orgStatus !== "verified") {
        return showNotice(
            "Your organization isn't verified yet",
            "Applicants appear here once your organization has been verified and you have listings.",
            [linkTo("Go to home", "index.html", "btn btn-primary")]
        );
    }

    // ----- Only this organization's listings and their applications -----
    const myListings = getOpportunities().filter((o) => o.postedBy === account.email);
    const myIds = myListings.map((o) => Number(o.id));
    const titleOf = (id) => (myListings.find((o) => Number(o.id) === Number(id)) || {}).title || "Removed listing";
    const listingOf = (id) => myListings.find((o) => Number(o.id) === Number(id));
    const isPast = (a) => {
        const opp = listingOf(a.oppId);
        return a.status === "accepted" && (!opp || opp.deadline < dateString(new Date()));
    };
    const mineTitle = (a) => titleOf(a.oppId) !== "Removed listing" ? titleOf(a.oppId) : a.oppTitle || "Removed listing";
    const owns = (a) => myIds.includes(Number(a.oppId)) || a.orgEmail === account.email;

    const search = document.getElementById("applSearch");
    const oppSelect = document.getElementById("applOpp");
    const tabsBox = document.getElementById("applTabs");
    const statsBox = document.getElementById("applStats");
    const list = document.getElementById("applList");
    const empty = document.getElementById("applEmpty");
    let tab = "all";

    myListings.forEach((o) => oppSelect.append(new Option(o.title, o.id)));
    rootBox.hidden = false;

    function mine() {
        return getApplications().filter(owns);
    }

    function setStatus(id, status) {
        const all = getApplications();
        const app = all.find((a) => a.id === id);
        if (!app || !owns(app)) return; // never change someone else's applicants
        app.status = status;
        saveApplications(all);
        render();
        if (typeof updateNavBadges === "function") updateNavBadges();
    }

    function stat(number, label) {
        const box = el("div", "appl-stat");
        box.append(el("b", "", String(number)), el("span", "", label));
        return box;
    }

    function card(a) {
        const status = STATUS_LABELS[a.status] ? a.status : "submitted";
        const box = el("div", "appl-card" + (status === "submitted" ? " is-new" : ""));

        const top = el("div", "appl-top");
        const initials = (a.fullName || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
        const who = el("div", "appl-who");
        const when = new Date(a.appliedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
        who.append(el("div", "appl-name", a.fullName), el("div", "appl-for", (isPast(a) ? "Interned for " : "Applied for ") + mineTitle(a) + " · " + when));
        top.append(el("div", "appl-avatar", initials), who, el("span", "appl-badge " + status, STATUS_LABELS[status]));

        const facts = el("div", "appl-facts");
        function fact(label, value, href) {
            const f = el("div", "");
            const v = el("div", "appl-fact-value");
            if (href) v.append(linkTo(value, href));
            else v.textContent = value;
            f.append(el("span", "appl-fact-label", label), v);
            facts.append(f);
        }
        fact("Email", a.email, "mailto:" + encodeURIComponent(a.email).replace("%40", "@"));
        fact("Phone", a.phone, "tel:" + String(a.phone).replace(/[^\d+]/g, ""));
        fact("Institution", a.institution);
        fact("Course", a.course + " · " + a.level);

        box.append(top, facts);

        if (a.message) {
            const msg = el("div", "");
            msg.append(el("span", "appl-msg-label", "Message"), el("div", "appl-msg", a.message));
            box.append(msg);
        }

        const actions = el("div", "appl-actions");
        const panel = profilePanel(a);
        panel.hidden = true;
        const viewBtn = el("button", "appl-btn cv", "View profile");
        viewBtn.type = "button";
        viewBtn.addEventListener("click", () => {
            panel.hidden = !panel.hidden;
            viewBtn.textContent = panel.hidden ? "View profile" : "Hide profile";
        });
        actions.append(viewBtn);
        // CV: only offer a download for a real file data URL
        if (a.cvData && String(a.cvData).startsWith("data:application/")) {
            const cv = linkTo("Download CV", a.cvData, "appl-btn cv");
            cv.download = a.cvName || "cv";
            actions.append(cv);
        } else {
            actions.append(el("span", "appl-btn cv disabled", "No CV"));
        }
        actions.append(el("span", "appl-spacer"));

        function action(text, cls, newStatus) {
            const b = el("button", "appl-btn " + cls, text);
            b.type = "button";
            b.addEventListener("click", () => setStatus(a.id, newStatus));
            actions.append(b);
        }
        if (status !== "shortlisted") action("Shortlist", "shortlist", "shortlisted");
        if (status !== "accepted") action("Accept", "accept", "accepted");
        if (status !== "rejected") action("Reject", "reject", "rejected");
        if (status !== "submitted") action("Reset to New", "reset", "submitted");

        box.append(actions, panel);
        return box;
    }

    // The student's own profile (live, not the copy sent with the application)
    function profilePanel(a) {
        const student = getUsers().find((u) => u.email === a.applicantEmail);
        const sp = (student && student.studentProfile) || {};
        const panel = el("div", "appl-profile");
        panel.append(el("div", "appl-profile-title", "Student profile"));

        const grid = el("div", "appl-facts");
        function row(label, value) {
            const f = el("div", "");
            f.append(el("span", "appl-fact-label", label), el("div", "appl-fact-value", value || "-"));
            grid.append(f);
        }
        row("Name", (student && student.fullName) || a.fullName);
        row("Institution", sp.institution || a.institution);
        row("Course", sp.course || a.course);
        row("Level", sp.level || a.level);
        row("Phone", sp.phone || a.phone);
        row("Member since", student && student.createdAt ? new Date(student.createdAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "-");
        panel.append(grid);

        // CV from the profile first; the copy sent with the application is the fallback
        const cv = student && student.cv && student.cv.data ? student.cv : a.cvData ? { name: a.cvName, data: a.cvData } : null;
        const cvRow = el("div", "appl-profile-cv");
        if (cv && String(cv.data).startsWith("data:application/")) {
            const link = linkTo("📄 " + (cv.name || "CV"), cv.data, "appl-btn cv");
            link.download = cv.name || "cv";
            cvRow.append(el("span", "appl-fact-label", "CV on profile"), link);
        } else cvRow.append(el("span", "appl-fact-label", "CV on profile"), el("span", "", "No CV"));
        panel.append(cvRow);

        // history with this company
        const before = orgApplications(account.email).filter((x) => x.applicantEmail === a.applicantEmail && x.id !== a.id);
        const interned = before.filter((x) => x.status === "accepted");
        const hist = el("div", "appl-profile-hist");
        if (interned.length) {
            hist.textContent = "Interned with you before: " + interned.map((x) => mineTitle(x)).join(", ");
        } else if (before.length) {
            hist.textContent = "Has applied to you " + before.length + (before.length === 1 ? " other time." : " other times.");
        } else hist.textContent = "First time applying to your company.";
        panel.append(hist);
        return panel;
    }

    function render() {
        const all = mine();
        const count = (s) => all.filter((a) => (STATUS_LABELS[a.status] ? a.status : "submitted") === s).length;

        document.getElementById("applSub").textContent = myListings.length || all.length
            ? all.length + (all.length === 1 ? " application" : " applications") + " across " + myListings.length +
            (myListings.length === 1 ? " listing" : " listings")
            : "You haven't posted any listings yet.";

        statsBox.replaceChildren(
            stat(all.length, "Total"),
            stat(count("submitted"), "New"),
            stat(count("shortlisted"), "Shortlisted"),
            stat(count("accepted"), "Accepted"),
            stat(all.filter(isPast).length, "Past interns")
        );

        const tabs = [["all", "All (" + all.length + ")"]]
            .concat(Object.keys(STATUS_LABELS).map((s) => [s, STATUS_LABELS[s] + " (" + count(s) + ")"]))
            .concat([[PAST_TAB, "Past interns (" + all.filter(isPast).length + ")"]]);
        tabsBox.replaceChildren(
            ...tabs.map(([key, label]) => {
                const b = el("button", "appl-tab" + (tab === key ? " active" : ""), label);
                b.type = "button";
                b.addEventListener("click", () => {
                    tab = key;
                    render();
                });
                return b;
            })
        );

        const q = search.value.trim().toLowerCase();
        const oppId = oppSelect.value;
        const shown = all
            .filter((a) =>
                tab === "all" ? true : tab === PAST_TAB ? isPast(a) : (STATUS_LABELS[a.status] ? a.status : "submitted") === tab
            )
            .filter((a) => !oppId || Number(a.oppId) === Number(oppId))
            .filter((a) => !q || [a.fullName, a.email, a.institution, a.course, a.level].join(" ").toLowerCase().includes(q))
            .sort((a, b) => String(b.appliedAt).localeCompare(String(a.appliedAt))); // newest first

        list.replaceChildren(...shown.map(card));
        empty.hidden = shown.length > 0;
        empty.textContent = tab === PAST_TAB && !shown.length
            ? "No past interns yet. Students you accept appear here once their opportunity has closed."
            : all.length
                ? "No applicants match these filters."
                : "No one has applied yet. Applications will appear here as students send them.";
    }

    search.addEventListener("input", render);
    oppSelect.addEventListener("change", render);
    window.addEventListener("storage", render); // new application from another tab
    render();
}

document.addEventListener("DOMContentLoaded", initApplicants);