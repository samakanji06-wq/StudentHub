// profile.js - the profile page (profile.html).
// Load after auth.js, opportunities.js and nav.js:
//   <script src="auth.js"></script><script src="opportunities.js"></script>
//   <script src="nav.js"></script><script src="profile.js"></script>
//
// Prototype: everything is read from and written to localStorage. With a backend, each of these
// actions becomes a request to the server (update name, change password, delete account).

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text; // textContent: safe for anything users typed
    return node;
}

function linkTo(text, href, className) {
    const a = el("a", className, text);
    a.href = href;
    return a;
}

// RC1234567 -> RC••••567 (the full number isn't shown on screen)
function maskRc(rc) {
    if (!rc) return "-";
    return rc.slice(0, 2) + "••••" + rc.slice(-3);
}

function initialsOf(name) {
    return (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
}

function formatDate(iso) {
    return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function showNotice(title, text, actions) {
    const box = document.getElementById("pfMessage");
    box.replaceChildren(el("div", "pf-message-title", title), el("div", "pf-message-text", text));
    const row = el("div", "");
    actions.forEach((a) => row.append(a));
    box.append(row);
    box.hidden = false;
}

// What a student sees for each status the organization sets
const STUDENT_STATUS = {
    submitted: "Submitted",
    shortlisted: "Shortlisted",
    accepted: "Accepted",
    rejected: "Not selected",
};

function initProfile() {
    const root = document.getElementById("pfRoot");
    if (!root) return;

    const account = getCurrentAccount();
    if (!account) {
        return showNotice("Log in to see your profile", "Your profile is only available when you are logged in.", [
            linkTo("Log in", "login.html", "pf-btn pf-link"),
        ]);
    }
    root.hidden = false;

    // ----- Identity card -----
    document.getElementById("pfAvatar").textContent = initialsOf(account.fullName);
    document.getElementById("pfName").textContent = account.fullName;
    document.getElementById("pfEmail").textContent = account.email;
    document.getElementById("pfSince").textContent = account.createdAt ? "Member since " + formatDate(account.createdAt) : "";

    const badges = document.getElementById("pfBadges");
    const roleLabel = { student: "Student", organization: "Organization", admin: "Admin" }[account.role] || "Student";
    badges.append(el("span", "pf-badge", roleLabel));
    if (account.role === "organization") {
        const st = account.orgStatus || "pending";
        badges.append(el("span", "pf-badge " + (st === "info_needed" ? "pending" : st), st === "verified" ? "Verified" : st === "rejected" ? "Rejected" : st === "info_needed" ? "More information needed" : "Pending verification"));

        const org = document.getElementById("pfOrg");
        const name = el("div", "");
        name.append(el("b", "", "Organization: "), document.createTextNode(account.orgName || "-"));
        const rc = el("div", "");
        rc.append(el("b", "", "CAC number: "), document.createTextNode(maskRc(account.rcNumber)));
        org.append(name, rc);
        org.hidden = false;
    }

    document.getElementById("pfLogout").addEventListener("click", logout);

    // ----- Account details: change name -----
    const detailsForm = document.getElementById("detailsForm");
    const nameInput = document.getElementById("pfFullname");
    nameInput.value = account.fullName;
    document.getElementById("pfEmailInput").value = account.email;
    clearOnInput(detailsForm);

    detailsForm.addEventListener("submit", (e) => {
        e.preventDefault();
        clearErrors(detailsForm);
        const name = nameInput.value.trim();
        if (name.length < 2) return setFieldError(nameInput, "Please enter your full name.");

        const users = getUsers();
        const me = users.find((u) => u.email === account.email);
        me.fullName = name;
        saveUsers(users);

        // keep the logged-in session in step (it may live in localStorage or sessionStorage)
        [localStorage, sessionStorage].forEach((store) => {
            try {
                const session = JSON.parse(store.getItem(SESSION_KEY));
                if (session) {
                    session.fullName = name;
                    store.setItem(SESSION_KEY, JSON.stringify(session));
                }
            } catch (err) {
                /* storage not available: nothing to update */
            }
        });

        document.getElementById("pfName").textContent = name;
        document.getElementById("pfAvatar").textContent = initialsOf(name);
        showFormMessage(detailsForm, "Your name has been updated.", "success");
    });

    // ----- Change password -----
    const passwordForm = document.getElementById("passwordForm");
    const current = document.getElementById("pfCurrent");
    const newPass = document.getElementById("pfNew");
    const confirmPass = document.getElementById("pfConfirm");
    const passBtn = passwordForm.querySelector("button[type='submit']");
    clearOnInput(passwordForm);

    passwordForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        clearErrors(passwordForm);

        let ok = true;
        if (!current.value) {
            setFieldError(current, "Enter your current password.");
            ok = false;
        }
        if (newPass.value.length < 8) {
            setFieldError(newPass, "Password must be at least 8 characters.");
            ok = false;
        } else if (!/[A-Za-z]/.test(newPass.value) || !/\d/.test(newPass.value)) {
            setFieldError(newPass, "Use at least one letter and one number.");
            ok = false;
        }
        if (confirmPass.value !== newPass.value) {
            setFieldError(confirmPass, "Passwords do not match.");
            ok = false;
        }
        if (!ok) return;

        setLoading(passBtn, true, "Updating...");
        try {
            if ((await hashPassword(current.value)) !== account.passwordHash) {
                setFieldError(current, "That isn't your current password.");
                return setLoading(passBtn, false);
            }
            const users = getUsers();
            const me = users.find((u) => u.email === account.email);
            me.passwordHash = await hashPassword(newPass.value);
            saveUsers(users);
            account.passwordHash = me.passwordHash; // so a second change in the same visit still works
            passwordForm.reset();
            showFormMessage(passwordForm, "Password updated.", "success");
        } catch (err) {
            console.error(err);
            showFormMessage(passwordForm, "Something went wrong. Please try again.", "error");
        }
        setLoading(passBtn, false);
    });

    // ----- Activity (depends on the role) -----
    const activity = document.getElementById("pfActivity");

    function statBox(number, label) {
        const box = el("div", "pf-stat");
        box.append(el("b", "", String(number)), el("span", "", label));
        return box;
    }

    if (account.role === "student") {
        // ----- Student details and CV (kept on the profile; companies you apply to can see them) -----
        const sp = account.studentProfile || {};
        const detailsCard = el("div", "pf-card");
        detailsCard.append(el("h2", "pf-heading", "Student details"));
        const dForm = document.createElement("form");
        dForm.noValidate = true;
        const fields = {};
        [
            ["institution", "Institution", "e.g. University of Ibadan"],
            ["course", "Course of study", "e.g. Computer Science"],
            ["level", "Level", "e.g. 300 Level, ND 2, HND 1"],
            ["phone", "Phone number", "e.g. 08012345678"],
        ].forEach(([key, label, ph]) => {
            const group = el("div", "form-group");
            const lab = el("label", "control-label", label);
            const input = document.createElement("input");
            input.type = "text";
            input.className = "form-control";
            input.id = "sp_" + key;
            input.placeholder = ph;
            input.value = sp[key] || "";
            lab.htmlFor = input.id;
            group.append(lab, input);
            dForm.append(group);
            fields[key] = input;
        });
        const dMsg = el("div", "form-message", "");
        const dSave = el("button", "btn-signin", "Save details");
        dSave.type = "submit";
        dForm.append(dMsg, dSave);
        dForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const users = getUsers();
            const me = users.find((u) => u.email === account.email);
            if (!me) return;
            me.studentProfile = {};
            Object.keys(fields).forEach((k) => (me.studentProfile[k] = fields[k].value.trim()));
            saveUsers(users);
            dMsg.className = "form-message success";
            dMsg.textContent = "Saved. These fill in your applications automatically.";
        });
        detailsCard.append(dForm);

        const cvCard = el("div", "pf-card");
        cvCard.append(el("h2", "pf-heading", "My CV"));
        const cvNote = el("div", "pf-hint", "Your CV stays on your profile. Companies you apply to can open it from your applicant profile, and it fills in your applications for you.");
        const cvCurrent = el("div", "pf-cv-current");
        const cvInput = document.createElement("input");
        cvInput.type = "file";
        cvInput.accept = ".pdf,.doc,.docx";
        cvInput.className = "form-control";
        const cvMsg = el("div", "form-message", "");
        const cvSave = el("button", "pf-btn pf-link", "Upload CV");
        cvSave.type = "button";
        const cvRemove = el("button", "pf-btn pf-row-delete", "Remove CV");
        cvRemove.type = "button";

        function showCv() {
            const cv = getCurrentAccount().cv;
            cvCurrent.replaceChildren();
            if (cv && cv.data && String(cv.data).startsWith("data:application/")) {
                const a = linkTo("📄 " + cv.name, cv.data, "pf-cv-link");
                a.download = cv.name;
                cvCurrent.append(a, el("span", "pf-cv-date", cv.updatedAt ? " · updated " + formatDate(cv.updatedAt) : ""));
                cvSave.textContent = "Replace CV";
                cvRemove.hidden = false;
            } else {
                cvCurrent.append(el("span", "pf-empty", "No CV saved yet."));
                cvSave.textContent = "Upload CV";
                cvRemove.hidden = true;
            }
        }
        cvSave.addEventListener("click", () => {
            cvMsg.className = "form-message error";
            cvMsg.textContent = "";
            const file = cvInput.files[0];
            if (!file) return (cvMsg.textContent = "Choose a PDF or Word file first.");
            const name = file.name.toLowerCase();
            if (![".pdf", ".doc", ".docx"].some((x) => name.endsWith(x))) return (cvMsg.textContent = "The CV must be a PDF or Word file.");
            if (file.size > 500 * 1024) return (cvMsg.textContent = "The CV is too big. Keep it under 500 KB.");
            const reader = new FileReader();
            reader.onload = () => {
                const users = getUsers();
                const me = users.find((u) => u.email === account.email);
                if (!me) return;
                me.cv = { name: file.name, data: reader.result, updatedAt: new Date().toISOString() };
                try {
                    saveUsers(users);
                } catch {
                    return (cvMsg.textContent = "Couldn't save. The browser storage may be full.");
                }
                cvInput.value = "";
                cvMsg.className = "form-message success";
                cvMsg.textContent = "CV saved to your profile.";
                showCv();
            };
            reader.onerror = () => (cvMsg.textContent = "Couldn't read that file. Try again.");
            reader.readAsDataURL(file);
        });
        cvRemove.addEventListener("click", () => {
            if (!confirm("Remove your saved CV from your profile? Applications you already sent keep their copy.")) return;
            const users = getUsers();
            const me = users.find((u) => u.email === account.email);
            if (!me) return;
            me.cv = undefined;
            saveUsers(users);
            cvMsg.className = "form-message success";
            cvMsg.textContent = "CV removed.";
            showCv();
        });
        showCv();
        cvCard.append(cvNote, cvCurrent, cvInput, cvMsg, cvSave, cvRemove);

        activity.before(detailsCard, cvCard);

        const mine = getApplications()
            .filter((a) => a.applicantEmail === account.email)
            .sort((a, b) => String(b.appliedAt).localeCompare(String(a.appliedAt)));
        const savedCount = getSavedIds().length;
        const count = (s) => mine.filter((a) => (a.status || "submitted") === s).length;

        activity.append(el("h2", "pf-heading", "My applications"));
        const quick = el("div", "pf-quick");
        quick.append(statBox(mine.length, "Applied"), statBox(count("shortlisted") + count("accepted"), "Shortlisted or accepted"), statBox(savedCount, "Saved"));
        activity.append(quick);

        if (!mine.length) {
            activity.append(el("div", "pf-empty", "You haven't applied to anything yet."));
        }
        mine.forEach((a) => {
            const status = STUDENT_STATUS[a.status] ? a.status : "submitted";
            const row = el("div", "pf-row");
            const main = el("div", "pf-row-main");
            const title = el("div", "pf-row-title");
            title.append(linkTo(a.oppTitle, "opportunity.html?id=" + encodeURIComponent(a.oppId)));
            main.append(title, el("div", "pf-row-sub", a.orgName + " · Applied " + formatDate(a.appliedAt)));
            row.append(main, el("span", "pf-badge " + status, STUDENT_STATUS[status]));
            activity.append(row);
        });
        const links = el("div", "pf-links");
        links.append(linkTo("Find opportunities", "find.html", "pf-btn pf-link"), linkTo("Saved", "saved.html", "pf-btn pf-link"));
        activity.append(links);

        // ----- Reviews this student wrote -----
        const myReviews = getReviews().filter((r) => r.studentEmail === account.email);
        if (myReviews.length) {
            activity.append(el("h2", "pf-heading pf-heading-gap", "My reviews"));
            myReviews.forEach((r) => {
                const row = el("div", "pf-row");
                const main = el("div", "pf-row-main");
                main.append(el("div", "pf-row-title", r.orgName + "  " + starText(r.rating)), el("div", "pf-row-sub", r.text || "No comment"));
                const del = el("button", "pf-btn pf-row-delete", "Delete");
                del.type = "button";
                del.addEventListener("click", () => {
                    if (!confirm("Delete your review of " + r.orgName + "?")) return;
                    deleteReview(r.id);
                    window.location.reload();
                });
                row.append(main, del);
                activity.append(row);
            });
        }
    } else if (account.role === "organization") {
        const listings = getOpportunities().filter((o) => o.postedBy === account.email);
        const ids = listings.map((o) => Number(o.id));
        const apps = getApplications().filter((a) => ids.includes(Number(a.oppId)));

        // ----- Company profile: logo and description shown on the Companies page -----
        {
            const box = el("div", "pf-company");
            box.append(el("h2", "pf-heading", "Company profile"));
            const preview = el("div", "co-logo pf-logo-preview");
            const showLogo = (src) => {
                preview.replaceChildren();
                preview.classList.remove("co-logo-letter");
                if (src && /^data:image\/(png|jpeg);base64,/.test(String(src))) {
                    const img = document.createElement("img");
                    img.src = src;
                    img.alt = "Company logo";
                    preview.append(img);
                } else {
                    preview.classList.add("co-logo-letter");
                    preview.textContent = (account.orgName || "?").trim().charAt(0).toUpperCase();
                }
            };
            showLogo(account.logo);
            const logoInput = document.createElement("input");
            logoInput.type = "file";
            logoInput.accept = ".jpg,.jpeg,.png";
            logoInput.className = "form-control";
            const about = document.createElement("textarea");
            about.className = "form-control";
            about.rows = 3;
            about.maxLength = 300;
            about.placeholder = "One or two lines about what your company does";
            about.value = account.about || "";
            const msg = el("div", "form-message", "");
            const save = el("button", "pf-btn pf-link", "Save company profile");
            save.type = "button";
            save.addEventListener("click", () => {
                msg.textContent = "";
                msg.className = "form-message error";
                const f = logoInput.files[0];
                if (f && !["image/png", "image/jpeg"].includes(f.type)) return (msg.textContent = "The logo must be a PNG or JPG image.");
                if (f && f.size > 200 * 1024) return (msg.textContent = "That logo is too big. Keep it under 200 KB.");
                const finish = (logo) => {
                    const users = getUsers();
                    const me = users.find((u) => u.email === account.email);
                    if (!me) return;
                    if (logo) me.logo = logo;
                    me.about = about.value.trim();
                    try {
                        saveUsers(users);
                    } catch {
                        return (msg.textContent = "Couldn't save. The browser storage may be full.");
                    }
                    if (logo) {
                        account.logo = logo;
                        showLogo(logo);
                        removeLogo.hidden = false;
                    }
                    msg.className = "form-message success";
                    msg.textContent = "Saved. This is what students see on the Companies page.";
                };
                if (!f) return finish(null);
                const reader = new FileReader();
                reader.onload = () => finish(reader.result);
                reader.onerror = () => (msg.textContent = "Couldn't read that file. Try again.");
                reader.readAsDataURL(f);
            });
            const hint = el("div", "field-hint", "You can change your logo or description at any time. Changes show on your company card straight away.");
            const removeLogo = el("button", "pf-btn pf-row-delete", "Remove logo");
            removeLogo.type = "button";
            removeLogo.hidden = !account.logo;
            removeLogo.addEventListener("click", () => {
                const users = getUsers();
                const me = users.find((u) => u.email === account.email);
                if (!me) return;
                me.logo = "";
                saveUsers(users);
                account.logo = "";
                showLogo("");
                removeLogo.hidden = true;
                msg.className = "form-message success";
                msg.textContent = "Logo removed.";
            });
            box.append(preview, hint, logoInput, about, msg, save, removeLogo);
            activity.append(box);
        }

        // ----- Verification status (shown until the organization is verified) -----
        if (account.orgStatus !== "verified") {
            const st = account.orgStatus || "pending";
            const box = el("div", "pf-verify");
            box.append(el("h2", "pf-heading", "Verification"));
            if (st === "pending") {
                box.append(el("div", "pf-verify-text", "Your details and documents are being reviewed. You can post opportunities once you are verified."));
            } else if (st === "rejected") {
                box.append(el("div", "pf-verify-text", "Your organization could not be verified." + (account.reviewNote ? " Reason: " + account.reviewNote : "")));
            } else {
                box.append(el("div", "pf-verify-text", "We need more information before we can verify you:"));
                box.append(el("div", "pf-verify-ask", account.reviewNote || ""));
                const reply = document.createElement("textarea");
                reply.className = "form-control";
                reply.rows = 3;
                reply.maxLength = 1000;
                reply.placeholder = "Your reply (optional if you are only sending a document)";
                const file = document.createElement("input");
                file.type = "file";
                file.accept = ".pdf,.jpg,.jpeg,.png";
                file.className = "form-control";
                const err = el("div", "field-error", "");
                const send = el("button", "pf-btn pf-link", "Send to admin");
                send.type = "button";
                send.addEventListener("click", () => {
                    err.textContent = "";
                    const f = file.files[0];
                    if (!reply.value.trim() && !f) return (err.textContent = "Write a reply or attach a document.");
                    if (f && !["application/pdf", "image/jpeg", "image/png"].includes(f.type)) return (err.textContent = "The file must be a PDF, JPG or PNG.");
                    if (f && f.size > 500 * 1024) return (err.textContent = "That file is too big. Keep it under 500 KB.");
                    const finish = (doc) => {
                        const users = getUsers();
                        const me = users.find((u) => u.email === account.email);
                        if (!me) return;
                        if (doc) me.extraDocs = (me.extraDocs || []).concat([doc]);
                        me.infoReply = reply.value.trim() || undefined;
                        me.orgStatus = "pending";
                        saveUsers(users);
                        window.location.reload();
                    };
                    if (!f) return finish(null);
                    const reader = new FileReader();
                    reader.onload = () => finish({ name: f.name, data: reader.result });
                    reader.onerror = () => (err.textContent = "Couldn't read that file. Try again.");
                    reader.readAsDataURL(f);
                });
                box.append(reply, file, err, send);
            }
            activity.append(box);
        }

        // ----- Reviews students wrote about this company -----
        {
            const rating = orgRating(account.email);
            const reviews = reviewsFor(account.email);
            activity.append(el("h2", "pf-heading", "Student reviews"));
            activity.append(
                el(
                    "div",
                    "pf-hint",
                    rating.show
                        ? "★ " + rating.avg.toFixed(1) + " average from " + rating.count + " reviews. Students see this on your company card."
                        : reviews.length
                            ? reviews.length + (reviews.length === 1 ? " review" : " reviews") + " so far. Your average shows once you have " + REVIEW_MIN_SCORE + "."
                            : "No reviews yet. Students can review you after they apply to one of your opportunities."
                )
            );
            reviews.forEach((r) => {
                const row = el("div", "pf-row");
                const main = el("div", "pf-row-main");
                const who = shortName(r.studentName) + (internedWith(r.studentEmail, account.email) ? "  (interned here)" : "");
                main.append(el("div", "pf-row-title", starText(r.rating) + "  " + who), el("div", "pf-row-sub", r.text || "No comment"));
                row.append(main, el("span", "pf-row-date", new Date(r.createdAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" })));
                row.classList.add("pf-row-review");
                const answer = replyBlock(r, account.orgName);
                if (answer) main.append(answer);
                main.append(replyEditor(r, account.email, () => window.location.reload()));
                activity.append(row);
            });
            if (account.id) {
                const see = el("div", "pf-links");
                see.append(linkTo("See your company page", "find.html?org=" + encodeURIComponent(account.id) + "#reviews", "pf-btn pf-link"));
                activity.append(see);
            }
        }

        activity.append(el("h2", "pf-heading pf-heading-gap", "My listings"));
        const quick = el("div", "pf-quick");
        quick.append(
            statBox(listings.length, "Listings"),
            statBox(listings.filter((o) => o.status === "approved").length, "Published"),
            statBox(apps.length, "Applications")
        );
        activity.append(quick);

        if (!listings.length) activity.append(el("div", "pf-empty", "You haven't posted anything yet."));
        listings.forEach((o) => {
            const row = el("div", "pf-row");
            const main = el("div", "pf-row-main");
            const title = el("div", "pf-row-title");
            const expired = isExpired(o);
            if (o.status === "approved" && !expired) title.append(linkTo(o.title, "opportunity.html?id=" + encodeURIComponent(o.id)));
            else title.textContent = o.title;
            const n = apps.filter((a) => Number(a.oppId) === Number(o.id)).length;
            main.append(
                title,
                el("div", "pf-row-sub", o.type + " · " + o.location + " · " + n + (n === 1 ? " applicant" : " applicants") + " · Deadline " + o.deadline)
            );

            let label = o.status === "approved" ? "Published" : o.status === "pending" ? "In review" : "Rejected";
            let cls = o.status;
            if (expired) {
                label = "Expired";
                cls = "rejected";
            }

            const del = el("button", "pf-btn pf-row-delete", "Delete");
            del.type = "button";
            del.addEventListener("click", () => {
                const extra = n ? " Its " + n + (n === 1 ? " application" : " applications") + " will be deleted too." : "";
                if (!confirm("Delete \"" + o.title + "\"?" + extra + " This can't be undone.")) return;
                deleteOpportunity(o.id);
                window.location.reload();
            });

            const edit = linkTo("Edit", "postopportunities.html?edit=" + encodeURIComponent(o.id), "pf-btn pf-row-edit");

            row.append(main, el("span", "pf-badge " + cls, label), edit, del);
            activity.append(row);
        });
        const links = el("div", "pf-links");
        links.append(linkTo("Post an opportunity", "postopportunities.html", "pf-btn pf-link"), linkTo("See applicants", "applicants.html", "pf-btn pf-link"));
        activity.append(links);
    } else {
        activity.append(el("h2", "pf-heading", "Admin"));
        activity.append(el("div", "pf-empty", "You are signed in as an administrator."));
        const links = el("div", "pf-links");
        links.append(linkTo("Open the admin dashboard", "admin.html", "pf-btn pf-link"));
        activity.append(links);
    }

    // ----- Delete account -----
    document.getElementById("pfDelete").addEventListener("click", () => {
        if (account.role === "admin") {
            return alert("Admin accounts can't be deleted here. Change the role first.");
        }
        const sure = confirm("Delete your account and everything connected to it? This can't be undone.");
        if (!sure) return;

        saveUsers(getUsers().filter((u) => u.email !== account.email));

        const saved = getSavedMap();
        delete saved[account.email];
        localStorage.setItem(SAVED_KEY, JSON.stringify(saved));

        let removedIds = [];
        if (account.role === "organization") {
            removedIds = getOpportunities().filter((o) => o.postedBy === account.email).map((o) => Number(o.id));
            saveOpportunities(getOpportunities().filter((o) => o.postedBy !== account.email));
        }
        saveApplications(
            getApplications().filter(
                (a) => a.applicantEmail !== account.email && !removedIds.includes(Number(a.oppId)) && a.orgEmail !== account.email
            )
        );
        saveReviews(getReviews().filter((r) => r.studentEmail !== account.email && r.orgEmail !== account.email));

        logout();
    });
}

document.addEventListener("DOMContentLoaded", initProfile);