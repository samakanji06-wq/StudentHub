const OPPS_KEY = "student_opportunities";

function getOpportunities() {
    try {
        return JSON.parse(localStorage.getItem(OPPS_KEY)) || [];
    } catch {
        return [];
    }
}

function saveOpportunities(list) {
    localStorage.setItem(OPPS_KEY, JSON.stringify(list));
}

function getApprovedOpportunities() {
    return getOpportunities().filter((opp) => opp.status === "approved");
}

const SCAM_PHRASES = [
    "western union",
    "bitcoin",
    "gift card",
    "send money",
    "wire transfer",
    "bank details",
    "atm pin",
    "bvn",
    "guaranteed job",
    "guaranteed placement",
];
const PERSONAL_EMAIL = /@(gmail|yahoo|ymail|hotmail|outlook)\./i;

function screenOpportunity(opp, ignoreId) {
    const text = [
        opp.title,
        opp.eligibility,
        opp.description,
        opp.feeReason,
        opp.applyInfo,
    ]
        .join(" ")
        .toLowerCase();

    const rejectReasons = SCAM_PHRASES.filter((phrase) => text.includes(phrase)).map(
        (phrase) => 'Contains suspicious wording ("' + phrase + '")'
    );
    if (rejectReasons.length) {
        return {
            status: "rejected",
            reasons: rejectReasons,
        };
    }

    const reviewReasons = [];

    if (opp.feeType === "paid") {
        reviewReasons.push("Requires students to pay a fee");
    }
    if (PERSONAL_EMAIL.test(opp.applyInfo)) {
        reviewReasons.push("Uses a personal email address instead of company one");
    }

    const duplicate = getOpportunities().some(
        (o) =>
            Number(o.id) !== Number(ignoreId) &&
            o.status !== "rejected" &&
            o.orgName.trim().toLowerCase() === opp.orgName.trim().toLowerCase() &&
            o.title.trim().toLowerCase() === opp.title.trim().toLowerCase()
    );

    if (duplicate) {
        reviewReasons.push("Duplicate of an existing opportunity");
    }
    if (reviewReasons.length) {
        return {
            status: "pending",
            reasons: reviewReasons,
        };
    }

    return {
        status: "approved",
        reasons: [],
    };
}

// ---------- Saved opportunities (kept separately for each logged-in account) ----------

const SAVED_KEY = "studenthub_saved";

function getSavedMap() {
    try {
        return JSON.parse(localStorage.getItem(SAVED_KEY)) || {};
    } catch {
        return {};
    }
}

// IDs saved by the person who is logged in ([] if nobody is)
function getSavedIds() {
    const user = getCurrentUser();
    return user ? getSavedMap()[user.email] || [] : [];
}

function isSaved(id) {
    return getSavedIds().includes(Number(id));
}

// Saves it if not saved, removes it if saved.
// Returns true (now saved), false (now removed), or null (not logged in).
function toggleSaved(id) {
    const user = getCurrentUser();
    if (!user) return null;

    const map = getSavedMap();
    const list = map[user.email] || [];
    const position = list.indexOf(Number(id));
    if (position >= 0) {
        list.splice(position, 1);
    } else {
        list.push(Number(id));
    }
    map[user.email] = list;
    localStorage.setItem(SAVED_KEY, JSON.stringify(map));
    document.dispatchEvent(new Event("saved-changed")); // lets the navbar badge update straight away
    return position < 0;
}

function requireLoginToSave() {
    alert("Please log in to save opportunities.");
    window.location.href = "login.html";
}

// ---------- Applications (kept in localStorage for now; a backend table later) ----------

const APPS_KEY = "studenthub_applications";

function getApplications() {
    try {
        return JSON.parse(localStorage.getItem(APPS_KEY)) || [];
    } catch {
        return [];
    }
}

function saveApplications(list) {
    localStorage.setItem(APPS_KEY, JSON.stringify(list));
}

// The application the logged-in person already sent for this opportunity (or undefined)
function findMyApplication(oppId) {
    const user = getCurrentUser();
    if (!user) return undefined;
    return getApplications().find(
        (a) => Number(a.oppId) === Number(oppId) && a.applicantEmail === user.email
    );
}

// ---------- Deadlines, deleting and clean-up ----------

const EXPIRED_KEEP_DAYS = 60; // an expired listing is deleted for good this many days after its deadline

function dateString(date) {
    return (
        date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0")
    );
}

// true once the deadline has passed (the deadline day itself is still open)
function isExpired(opp) {
    return Boolean(opp.deadline) && opp.deadline < dateString(new Date());
}

// Removes a listing for good, together with its applications and everyone's saved copy of it
function deleteOpportunity(id) {
    id = Number(id);
    saveOpportunities(getOpportunities().filter((o) => Number(o.id) !== id));
    // Accepted students stay on record as the company's past interns; everyone else's application goes with the listing
    const kept = getApplications()
        .filter((a) => Number(a.oppId) !== id || a.status === "accepted")
        .map((a) => (Number(a.oppId) === id ? { ...a, oppDeleted: true } : a));
    saveApplications(kept);

    const map = getSavedMap();
    let changed = false;
    Object.keys(map).forEach((email) => {
        const kept = map[email].filter((x) => Number(x) !== id);
        if (kept.length !== map[email].length) {
            map[email] = kept;
            changed = true;
        }
    });
    if (changed) localStorage.setItem(SAVED_KEY, JSON.stringify(map));
    document.dispatchEvent(new Event("saved-changed"));
}

// Deletes listings whose deadline passed more than EXPIRED_KEEP_DAYS ago.
// Runs when any page loads. With a backend, this becomes a job on the server that runs every night.
function purgeOldListings() {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - EXPIRED_KEEP_DAYS);
    const limit = dateString(cutoff);
    getOpportunities()
        .filter((o) => o.deadline && o.deadline < limit)
        .forEach((o) => deleteOpportunity(o.id));
}

purgeOldListings();

// ---------- Reviews and past interns ----------
// Students review companies they have applied to. One review per student per company.
const REVIEWS_KEY = "studenthub_reviews";
const REVIEW_MIN_SCORE = 3; // a company's average is only shown once it has this many reviews

function getReviews() {
    try {
        return JSON.parse(localStorage.getItem(REVIEWS_KEY)) || [];
    } catch {
        return [];
    }
}

function saveReviews(list) {
    localStorage.setItem(REVIEWS_KEY, JSON.stringify(list));
}

function reviewsFor(orgEmail) {
    return getReviews()
        .filter((r) => r.orgEmail === orgEmail)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function orgRating(orgEmail) {
    const list = reviewsFor(orgEmail);
    const avg = list.length ? list.reduce((sum, r) => sum + Number(r.rating), 0) / list.length : 0;
    return { count: list.length, avg: Math.round(avg * 10) / 10, show: list.length >= REVIEW_MIN_SCORE };
}

// Every application sent to this organization (kept even after a listing is deleted, if accepted)
function orgApplications(orgEmail) {
    const ids = getOpportunities().filter((o) => o.postedBy === orgEmail).map((o) => Number(o.id));
    return getApplications().filter((a) => a.orgEmail === orgEmail || ids.includes(Number(a.oppId)));
}

function studentApplicationsWith(studentEmail, orgEmail) {
    return orgApplications(orgEmail).filter((a) => a.applicantEmail === studentEmail);
}

function canReviewOrg(studentEmail, orgEmail) {
    return studentApplicationsWith(studentEmail, orgEmail).length > 0;
}

function internedWith(studentEmail, orgEmail) {
    return studentApplicationsWith(studentEmail, orgEmail).some((a) => a.status === "accepted");
}

// Adds or replaces this student's review of the company
function saveReview(orgEmail, student, rating, text) {
    const all = getReviews();
    const org = getUsers().find((u) => u.email === orgEmail);
    const now = new Date().toISOString();
    const existing = all.find((r) => r.orgEmail === orgEmail && r.studentEmail === student.email);
    if (existing) {
        existing.rating = rating;
        existing.text = text;
        existing.updatedAt = now;
    } else {
        all.push({
            id: Date.now(),
            orgEmail,
            orgName: org ? org.orgName : "",
            studentEmail: student.email,
            studentName: student.fullName || "Student",
            rating,
            text,
            createdAt: now,
        });
    }
    saveReviews(all);
}

function deleteReview(id) {
    saveReviews(getReviews().filter((r) => Number(r.id) !== Number(id)));
}

// 4 -> "★★★★☆"
function starText(n) {
    const full = Math.round(Number(n) || 0);
    return "★".repeat(full) + "☆".repeat(5 - full);
}

// "Ada Obi" -> "Ada O." (students aren't shown with their full name)
function shortName(name) {
    const parts = String(name || "Student").trim().split(/\s+/);
    return parts.length > 1 ? parts[0] + " " + parts[parts.length - 1][0].toUpperCase() + "." : parts[0];
}

// ---------- Company badges ----------
// Worked out from real data, so a company can't just claim one.
//   Verified              - an admin checked the company's CAC number, website and email
//   Replies to applicants - at least 3 applications received and 70%+ have been answered (not still "New")
//   Active poster         - 3 or more live listings
function orgBadges(opp) {
    const badges = [];
    const owner = getUsers().find((u) => u.email === opp.postedBy);
    if (owner && owner.orgStatus === "verified") {
        badges.push({ key: "verified", label: "Verified", hint: "Checked by StudentHub: CAC registration, website and company email." });
    }

    const mine = getOpportunities().filter((o) => o.postedBy === opp.postedBy);
    const ids = mine.map((o) => Number(o.id));
    const apps = getApplications().filter((a) => ids.includes(Number(a.oppId)));
    if (apps.length >= 3) {
        const answered = apps.filter((a) => a.status && a.status !== "submitted").length;
        if (answered / apps.length >= 0.7) {
            badges.push({ key: "replies", label: "Replies to applicants", hint: "This company answers most of the applications it receives." });
        }
    }

    if (mine.filter((o) => o.status === "approved" && !isExpired(o)).length >= 3) {
        badges.push({ key: "active", label: "Active poster", hint: "This company has 3 or more live opportunities." });
    }
    return badges;
}

// A row of badges to place under the company name (an empty fragment if there are none)
function orgBadgeRow(opp) {
    const frag = document.createDocumentFragment();
    const badges = orgBadges(opp);
    if (!badges.length) return frag;
    const row = document.createElement("div");
    row.className = "org-badges";
    badges.forEach((b) => {
        const span = document.createElement("span");
        span.className = "org-badge " + b.key;
        span.textContent = (b.key === "verified" ? "✓ " : "") + b.label;
        span.title = b.hint;
        row.append(span);
    });
    frag.append(row);
    return frag;
}

// ---------- Company cards (used on the Find page, Companies tab) ----------
function coEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

// Only show a logo that really is a PNG or JPG image we stored
function companyLogo(user) {
    const box = coEl("div", "co-logo");
    if (user.logo && /^data:image\/(png|jpeg);base64,/.test(String(user.logo))) {
        const img = document.createElement("img");
        img.src = user.logo;
        img.alt = "";
        box.append(img);
    } else {
        box.classList.add("co-logo-letter");
        box.textContent = (user.orgName || "?").trim().charAt(0).toUpperCase();
    }
    return box;
}

function companyStats(user) {
    const mine = getOpportunities().filter((o) => o.postedBy === user.email);
    const open = mine.filter((o) => o.status === "approved" && !isExpired(o)).length;
    const ids = mine.map((o) => Number(o.id));
    const apps = getApplications().filter((a) => ids.includes(Number(a.oppId)));
    const answered = apps.filter((a) => a.status && a.status !== "submitted").length;
    return {
        open,
        posted: mine.filter((o) => o.status === "approved").length,
        reply: apps.length >= 3 ? Math.round((answered / apps.length) * 100) + "%" : "New",
    };
}

function companyCard(user, opts) {
    const co = opts || {};
    const s = companyStats(user);
    const box = coEl("div", "co-card");

    const top = coEl("div", "co-top");
    const titles = coEl("div", "co-titles");
    const name = coEl("div", "co-name");
    name.append(coEl("span", "", user.orgName), ratingChip(user.email));
    titles.append(name, orgBadgeRow({ postedBy: user.email }));
    top.append(companyLogo(user), titles);

    const address = user.address ? coEl("div", "co-address", "📍 " + user.address) : null;
    const about = coEl("div", "co-about", user.about || "This company hasn't added a description yet.");

    const bottom = coEl("div", "co-bottom");
    const nums = coEl("div", "co-stats");
    [[s.open, "Open now"], [s.posted, "Posted"], [s.reply, "Reply rate"]].forEach(([n, label]) => {
        const stat = coEl("div", "co-stat");
        stat.append(coEl("b", "", String(n)), coEl("span", "", label));
        nums.append(stat);
    });

    // With filters active (Companies tab) the button counts only the matching opportunities
    const filtered = co.count !== undefined;
    const n = filtered ? co.count : s.open;
    let action;
    if (n) {
        const word = n === 1 ? "opportunity" : "opportunities";
        action = coEl("a", "co-btn", n + (filtered ? " matching " : " open ") + word);
        action.href = "find.html?org=" + encodeURIComponent(user.id) + (co.params ? "&" + co.params : "");
    } else {
        action = coEl("span", "co-btn co-btn-off", "No open opportunities");
    }
    bottom.append(nums, action);

    box.append(top);
    if (address) box.append(address);
    box.append(about, reviewsLink(user.email, user.id), bottom);
    return box;
}


// Verified organizations, optionally filtered by a search text (name or address)
function verifiedCompanies(query) {
    const q = String(query || "").trim().toLowerCase();
    return getUsers()
        .filter((u) => u.role === "organization" && u.orgStatus === "verified")
        .filter((u) => !q || [u.orgName, u.address].join(" ").toLowerCase().includes(q))
        .sort((a, b) => companyStats(b).open - companyStats(a).open || String(a.orgName).localeCompare(String(b.orgName)));
}

// ---------- Opportunity card (same look as the company cards) ----------
// options: { closed: true }            -> shows "Applications closed"
//          { remove: () => {...} }      -> the second button removes instead of saving (Saved page)
function opportunityCard(opp, options) {
    const opts = options || {};
    const owner = getUsers().find((u) => u.email === opp.postedBy) || { orgName: opp.orgName };
    const box = coEl("section", "co-card opp-card");

    const top = coEl("div", "co-top");
    const titles = coEl("div", "co-titles");
    const oName = coEl("div", "co-name");
    if (owner.id) {
        const a = coEl("a", "co-name-link", opp.orgName);
        a.href = "find.html?org=" + encodeURIComponent(owner.id);
        a.title = "See this company, its opportunities and reviews";
        oName.append(a);
    } else oName.append(coEl("span", "", opp.orgName));
    oName.append(ratingChip(opp.postedBy));
    titles.append(oName, orgBadgeRow(opp));
    top.append(companyLogo(owner), titles);

    const field = !opp.course || opp.course === "Any" ? "Open to all courses" : opp.course;
    const fee = opp.feeType === "paid" ? "₦" + Number(opp.feeAmount).toLocaleString() : "Free";

    const nums = coEl("div", "co-stats");
    [
        [opp.type, "Type"],
        [opp.duration, "Duration"],
        [fee, "Student fee"],
        [opts.closed ? "Closed" : opp.deadline, opts.closed ? "Applications" : "Deadline"],
    ].forEach(([value, label]) => {
        const stat = coEl("div", "co-stat" + (opts.closed && label === "Applications" ? " saved-closed" : ""));
        stat.append(coEl("b", "", String(value)), coEl("span", "", label));
        nums.append(stat);
    });

    const actions = coEl("div", "opp-actions");
    const view = coEl("button", "co-btn co-btn-view", "View");
    view.type = "button";
    view.dataset.id = opp.id;
    view.addEventListener("click", () => {
        window.location.href = "opportunity.html?id=" + encodeURIComponent(opp.id);
    });
    const second = coEl("button", "co-btn co-btn-save", opts.remove ? "Remove" : isSaved(opp.id) ? "Saved ✓" : "Save");
    second.classList.toggle("is-saved", !opts.remove && isSaved(opp.id));
    second.type = "button";
    second.dataset.id = opp.id;
    second.addEventListener("click", () => {
        if (opts.remove) return opts.remove();
        const nowSaved = toggleSaved(opp.id);
        if (nowSaved === null) return requireLoginToSave();
        second.textContent = nowSaved ? "Saved ✓" : "Save";
        second.classList.toggle("is-saved", nowSaved);
    });
    actions.append(view, second);

    box.append(
        top,
        coEl("div", "opp-title", opp.title),
        coEl("div", "co-address", "📍 " + (opp.address || opp.location) + "   ·   🎓 " + field),
        coEl("div", "co-about", opp.description),
        coEl("div", "co-bottom")
    );
    box.lastChild.append(nums, actions);
    return box;
}

// The company block shown above its opportunities (find.html?org=<id>)
function companyHeader(user) {
    const box = coEl("div", "co-card co-header org-header");
    const top = coEl("div", "co-top");
    const titles = coEl("div", "co-titles");
    const hName = coEl("div", "co-name");
    hName.append(coEl("span", "", user.orgName), ratingChip(user.email));
    titles.append(hName, orgBadgeRow({ postedBy: user.email }));
    top.append(companyLogo(user), titles);
    box.append(top);
    if (user.address) box.append(coEl("div", "co-address", "📍 " + user.address));
    const site = typeof websiteHost === "function" ? websiteHost(user.website || "") : "";
    if (site) {
        const line = coEl("div", "co-address", "🌐 ");
        const a = coEl("a", "", site);
        a.href = "https://" + site;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        line.append(a);
        box.append(line);
    }
    if (user.about) box.append(coEl("div", "co-about co-about-full", user.about));
    const back = coEl("a", "co-back", "← See all companies");
    back.href = "find.html?tab=companies";
    const all = coEl("a", "co-back", "Show opportunities from every company");
    all.href = "find.html";
    const links = coEl("div", "co-header-links");
    const rv = coEl("a", "co-back", "★ Reviews (" + reviewsFor(user.email).length + ")");
    rv.href = "#reviews";
    links.append(rv, back, all);
    box.append(links);
    return box;
}

function websiteHost(url) {
    try {
        const u = new URL(/^https?:\/\//i.test(url) ? url : "https://" + url);
        const host = u.hostname.toLowerCase().replace(/^www\./, "");
        return host.includes(".") ? host : "";
    } catch {
        return "";
    }
}

// "★ 4.3 (7)" beside a company name, once it has enough reviews (an empty fragment before that)
function ratingChip(orgEmail) {
    const frag = document.createDocumentFragment();
    const r = orgRating(orgEmail);
    if (!r.show) return frag;
    const chip = coEl("span", "co-rating", "★ " + r.avg.toFixed(1) + " (" + r.count + ")");
    chip.title = r.count + " student reviews";
    frag.append(chip);
    return frag;
}

// "★ 4.3 (7) · Read reviews" - a link to the company page, where the reviews and the review form are
function reviewsLink(orgEmail, orgId) {
    const owner = getUsers().find((u) => u.email === orgEmail);
    const id = orgId || (owner && owner.id);
    const r = orgRating(orgEmail);
    const text = r.show
        ? "★ " + r.avg.toFixed(1) + " · " + r.count + " reviews · Read or write a review"
        : r.count
            ? r.count + (r.count === 1 ? " review" : " reviews") + " · Read or write a review"
            : "No reviews yet · Be the first to review";
    const a = coEl("a", "co-reviews-link", text);
    a.href = id ? "find.html?org=" + encodeURIComponent(id) + "#reviews" : "find.html?tab=companies";
    return a;
}

// ---------- Company replies to reviews ----------
// A company can answer each review once (and edit or delete its answer). Only the reviewed company can do this.
function saveReply(reviewId, orgEmail, text) {
    const all = getReviews();
    const r = all.find((x) => Number(x.id) === Number(reviewId));
    if (!r || r.orgEmail !== orgEmail) return false;
    r.reply = { text: String(text).trim().slice(0, 600), createdAt: new Date().toISOString() };
    saveReviews(all);
    return true;
}

function deleteReply(reviewId, orgEmail) {
    const all = getReviews();
    const r = all.find((x) => Number(x.id) === Number(reviewId));
    if (!r || r.orgEmail !== orgEmail) return false;
    delete r.reply;
    saveReviews(all);
    return true;
}

// The company's answer, shown under a review. Returns null when there is none.
function replyBlock(review, orgName) {
    if (!review.reply || !review.reply.text) return null;
    const box = coEl("div", "rv-reply");
    box.append(coEl("div", "rv-reply-head", "Response from " + (orgName || review.orgName || "the company")), coEl("div", "rv-text", review.reply.text));
    return box;
}

// Reply box for the reviewed company. onChange() is called after saving so the page can redraw.
function replyEditor(review, orgEmail, onChange) {
    const wrap = coEl("div", "rv-reply-editor");
    const open = coEl("button", "rv-reply-btn", review.reply ? "Edit your reply" : "Reply");
    open.type = "button";
    const form = coEl("div", "rv-reply-form");
    form.hidden = true;
    const text = document.createElement("textarea");
    text.className = "form-control";
    text.rows = 3;
    text.maxLength = 600;
    text.placeholder = "Reply politely and factually. Students and future applicants will see this.";
    text.value = review.reply ? review.reply.text : "";
    const msg = coEl("div", "form-message error", "");
    const save = coEl("button", "co-btn co-btn-view", "Post reply");
    save.type = "button";
    save.addEventListener("click", () => {
        if (text.value.trim().length < 3) return (msg.textContent = "Write your reply first.");
        saveReply(review.id, orgEmail, text.value);
        onChange();
    });
    const row = coEl("div", "rv-reply-actions");
    row.append(save);
    if (review.reply) {
        const del = coEl("button", "rv-delete", "Delete reply");
        del.type = "button";
        del.addEventListener("click", () => {
            if (!confirm("Delete your reply?")) return;
            deleteReply(review.id, orgEmail);
            onChange();
        });
        row.append(del);
    }
    form.append(text, msg, row);
    open.addEventListener("click", () => {
        form.hidden = !form.hidden;
    });
    wrap.append(open, form);
    return wrap;
}