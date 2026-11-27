// saved.js - the Saved page (saved.html)
// Load AFTER auth.js and opportunities.js:
//   <script src="auth.js"></script>
//   <script src="opportunities.js"></script>
//   <script src="nav.js"></script>
//   <script src="saved.js"></script>

function initSaved() {
    const list = document.getElementById("savedList");
    if (!list) return;

    const message = document.getElementById("savedMessage");
    const count = document.getElementById("savedCount");

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function today() {
        const d = new Date();
        return (
            d.getFullYear() + "-" +
            String(d.getMonth() + 1).padStart(2, "0") + "-" +
            String(d.getDate()).padStart(2, "0")
        );
    }

    // text, plus an optional link underneath
    function showMessage(text, linkText, href) {
        message.replaceChildren(el("div", "saved-msg-text", text));
        if (linkText) {
            const link = el("a", "saved-msg-link", linkText);
            link.href = href;
            message.append(link);
        }
        message.hidden = false;
    }

    function card(opp) {
        return opportunityCard(opp, {
            closed: opp.deadline < today(),
            remove: () => {
                toggleSaved(opp.id); // it is saved, so this removes it
                render();
            },
        });
    }

    function render() {
        list.replaceChildren();
        message.hidden = true;
        count.textContent = "";

        if (!getCurrentUser()) {
            showMessage("Log in to see the opportunities you have saved.", "Log in", "login.html");
            return;
        }

        // Newest saved first. Listings that were taken down are skipped.
        const approved = new Map(getApprovedOpportunities().map((o) => [o.id, o]));
        const items = getSavedIds().slice().reverse().map((id) => approved.get(id)).filter(Boolean);

        if (!items.length) {
            showMessage("You haven't saved any opportunities yet.", "Browse opportunities", "find.html");
            return;
        }

        count.textContent = items.length + (items.length === 1 ? " saved opportunity" : " saved opportunities");
        items.forEach((opp) => list.append(card(opp)));
    }

    render();
}

document.addEventListener("DOMContentLoaded", initSaved);