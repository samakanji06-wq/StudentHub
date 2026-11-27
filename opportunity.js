// opportunity.js - the details page (opportunity.html?id=123)
// Load AFTER auth.js and opportunities.js:
//   <script src="auth.js"></script>
//   <script src="opportunities.js"></script>
//   <script src="nav.js"></script>
//   <script src="opportunity.js"></script>

function initDetails() {
    const root = document.getElementById("detailRoot");
    if (!root) return;

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function message(text) {
        const box = el("div", "detail-card detail-message");
        box.append(el("div", "detail-msg-text", text));
        const back = el("a", "detail-btn primary", "Back to opportunities");
        back.href = "find.html";
        box.append(back);
        root.replaceChildren(box);
    }

    function today() {
        const d = new Date();
        return (
            d.getFullYear() + "-" +
            String(d.getMonth() + 1).padStart(2, "0") + "-" +
            String(d.getDate()).padStart(2, "0")
        );
    }

    function daysLeft(deadline) {
        const end = new Date(deadline + "T00:00:00");
        const start = new Date(today() + "T00:00:00");
        return Math.round((end - start) / 86400000);
    }

    // Students only ever see approved listings
    const id = new URLSearchParams(window.location.search).get("id");
    const opp = getOpportunities().find((o) => String(o.id) === String(id) && o.status === "approved");

    if (!opp) {
        message("This opportunity could not be found. It may have been removed.");
        return;
    }

    document.title = opp.title + " — StudentHub";

    const closed = opp.deadline < today();
    const left = daysLeft(opp.deadline);

    // ----- Header -----
    const card = el("div", "detail-card");
    const tags = el("div", "detail-tags");
    tags.append(el("span", "detail-tag", opp.type), el("span", "detail-tag", opp.location));

    card.append(tags, el("h2", "detail-title", opp.title), el("div", "detail-org", opp.orgName), orgBadgeRow(opp), reviewsLink(opp.postedBy));

    // ----- Facts -----
    const facts = el("div", "detail-facts");
    function fact(label, value) {
        const box = el("div", "detail-fact");
        box.append(el("span", "detail-fact-label", label), el("span", "detail-fact-value", value));
        facts.append(box);
    }

    fact("Location", opp.location);
    if (opp.address) fact("Address", opp.address);
    fact("Field of study", !opp.course || opp.course === "Any" ? "Open to all courses" : opp.course);
    fact("Duration", opp.duration);
    fact(
        "Application deadline",
        closed
            ? opp.deadline + " (closed)"
            : opp.deadline + (left === 0 ? " (today)" : " (" + left + (left === 1 ? " day" : " days") + " left)")
    );
    fact(
        "Cost to student",
        opp.feeType === "paid"
            ? "₦" + Number(opp.feeAmount).toLocaleString() + (opp.feeReason ? " (" + opp.feeReason + ")" : "")
            : "Free"
    );
    card.append(facts);

    // ----- Text sections -----
    function section(heading, text) {
        const block = el("div", "detail-section");
        block.append(el("h4", "detail-heading", heading), el("div", "detail-text", text));
        card.append(block);
    }

    section("About this opportunity", opp.description);
    section("Application requirements", opp.eligibility);
    section("How to apply", opp.applyInfo);

    if (opp.feeType === "paid") {
        const warn = el(
            "div",
            "detail-warning",
            "This organization asks students to pay a fee. Never send money to someone you haven't verified, " +
            "and report anything that looks suspicious."
        );
        card.append(warn);
    }

    // ----- Buttons -----
    const actions = el("div", "detail-actions");

    if (closed) {
        actions.append(el("span", "detail-btn disabled", "Applications closed"));
    } else if (typeof findMyApplication === "function" && findMyApplication(opp.id)) {
        actions.append(el("span", "detail-btn disabled", "Applied ✓"));
    } else {
        const apply = el("a", "detail-btn primary", "Apply Now");
        apply.href = "apply.html?id=" + encodeURIComponent(opp.id);
        actions.append(apply);
    }

    const save = el("button", "detail-btn secondary", isSaved(opp.id) ? "Saved ✓" : "Save");
    save.type = "button";
    save.addEventListener("click", () => {
        const nowSaved = toggleSaved(opp.id);
        if (nowSaved === null) return requireLoginToSave();
        save.textContent = nowSaved ? "Saved ✓" : "Save";
    });
    actions.append(save);

    const back = el("a", "detail-btn secondary", "Back");
    back.href = "find.html";
    actions.append(back);

    card.append(actions);
    root.replaceChildren(card);
}

document.addEventListener("DOMContentLoaded", initDetails);