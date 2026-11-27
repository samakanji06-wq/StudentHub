// apply.js - the application page (apply.html?id=...).
// Load after auth.js, opportunities.js and nav.js:
//   <script src="auth.js"></script><script src="opportunities.js"></script>
//   <script src="nav.js"></script><script src="apply.js"></script>
//
// Prototype: applications are saved in localStorage ("studenthub_applications").
// With a backend, POST the form (and the CV file) to the server instead.

const MAX_CV_BYTES = 500 * 1024; // keeps localStorage from filling up
const CV_TYPES = [".pdf", ".doc", ".docx"];

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text; // textContent: safe for anything typed by users
    return node;
}

function today() {
    const d = new Date();
    return (
        d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
    );
}

function link(text, href, className) {
    const a = el("a", className, text);
    a.href = href;
    return a;
}

// A centred message card replacing the form (errors, "already applied", success...)
function showMessage(root, title, text, actions, tick) {
    const box = el("div", "apply-message");
    if (tick) box.append(el("div", "apply-tick", "✓"));
    box.append(el("div", "apply-message-title", title), el("div", "apply-message-text", text));
    const row = el("div", "apply-message-actions");
    actions.forEach((a) => row.append(a));
    box.append(row);
    root.replaceChildren(box);
}

function initApply() {
    const root = document.getElementById("applyRoot");
    if (!root) return;

    const wrap = document.getElementById("applyWrap");
    const id = Number(new URLSearchParams(window.location.search).get("id"));
    const opp = getApprovedOpportunities().find((o) => Number(o.id) === id);
    const findBtn = () => link("Find opportunities", "find.html", "btn btn-primary");

    // ----- Can this person apply to this listing? -----
    if (!opp) {
        return showMessage(root, "Opportunity not found", "This listing doesn't exist or isn't available any more.", [findBtn()]);
    }
    if (opp.deadline < today()) {
        return showMessage(root, "Applications closed", "The deadline for this opportunity has passed.", [findBtn()]);
    }

    const account = getCurrentAccount();
    if (!account) {
        return showMessage(
            root,
            "Log in to apply",
            "You need a StudentHub account to apply. It only takes a minute, and it's free.",
            [link("Log in", "login.html", "btn btn-primary"), link("Create an account", "signup.html", "btn btn-outline")]
        );
    }
    if (account.role === "organization" || account.role === "admin") {
        return showMessage(
            root,
            "Student accounts only",
            "Organizations and admins can't apply to opportunities. Log in with a student account to apply.",
            [link("Back to the listing", "opportunity.html?id=" + opp.id, "btn btn-primary")]
        );
    }

    const previous = findMyApplication(opp.id);
    if (previous) {
        const when = new Date(previous.appliedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
        return showMessage(
            root,
            "You've already applied",
            "You sent an application for " + opp.title + " on " + when + ". You can't apply twice for the same opportunity.",
            [findBtn()]
        );
    }

    // ----- Show the form -----
    const summary = document.getElementById("applySummary");
    const initials = opp.orgName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("");

    const org = el("div", "apply-org");
    org.append(el("div", "apply-avatar", initials || "?"), el("div", "apply-org-name", opp.orgName));

    const chips = el("div", "apply-chips");
    chips.append(el("span", "apply-chip", opp.type), el("span", "apply-chip", "📍 " + opp.location));
    if (opp.duration) chips.append(el("span", "apply-chip", "🗓️ " + opp.duration));
    chips.append(
        opp.feeType === "paid"
            ? el("span", "apply-chip fee", "Fee: ₦" + Number(opp.feeAmount).toLocaleString())
            : el("span", "apply-chip free", "Free")
    );

    const daysLeft = Math.ceil((new Date(opp.deadline) - new Date(today())) / 86400000);
    const deadline = el("div", "apply-deadline");
    const left = el("span", daysLeft <= 7 ? "soon" : "", daysLeft === 0 ? "Closes today" : daysLeft + (daysLeft === 1 ? " day left" : " days left"));
    const due = el("span", "");
    due.append("Deadline: ", el("b", "", opp.deadline));
    deadline.append(due, left);

    summary.append(el("div", "apply-summary-label", "You are applying for"), org, el("div", "apply-summary-title", opp.title), chips, deadline);
    if (opp.feeType === "paid") {
        summary.append(
            el("div", "apply-warning", "This organization charges a fee. Never send money to someone you haven't verified.")
        );
    }
    root.replaceChildren(wrap);
    wrap.hidden = false;

    const form = wrap.querySelector("form");
    const submitBtn = form.querySelector("button[type='submit']");
    const f = {
        fullname: document.getElementById("fullname"),
        email: document.getElementById("email"),
        phone: document.getElementById("phone"),
        institution: document.getElementById("institution"),
        course: document.getElementById("course"),
        level: document.getElementById("level"),
        cv: document.getElementById("cv"),
        message: document.getElementById("message"),
    };
    const confirmBox = form.querySelector(".checkbox input[type='checkbox']");

    // Pre-fill what we already know (from the account and the student's saved profile details)
    const known = account.studentProfile || {};
    f.fullname.value = account.fullName || "";
    f.email.value = account.email || "";
    f.phone.value = known.phone || "";
    f.institution.value = known.institution || "";
    f.course.value = known.course || "";
    f.level.value = known.level || "";
    const savedCv = account.cv && account.cv.data ? account.cv : null;

    clearOnInput(form);

    // Show the chosen CV in the drop area. A CV saved on the profile is used unless another one is chosen.
    const dropzone = document.getElementById("dropzone");
    const dzMain = document.getElementById("dzMain");
    const dzSub = document.getElementById("dzSub");
    function showDefaultCv() {
        if (savedCv) {
            dropzone.classList.add("has-file");
            dzMain.textContent = "Using your saved CV: " + savedCv.name;
            dzSub.textContent = "Click to choose a different one for this application";
        } else {
            dropzone.classList.remove("has-file");
            dzMain.textContent = "Click to choose your CV, or drop it here";
            dzSub.textContent = "PDF or Word, up to 500 KB";
        }
    }
    showDefaultCv();
    f.cv.addEventListener("change", () => {
        const file = f.cv.files[0];
        if (file) {
            dropzone.classList.add("has-file");
            dzMain.textContent = file.name;
            dzSub.textContent = (file.size / 1024).toFixed(0) + " KB · click to change";
        } else showDefaultCv();
    });

    // Offer to keep a newly chosen CV on the profile (ticked when the profile has none yet)
    const keepRow = el("label", "apply-keep");
    const keepBox = document.createElement("input");
    keepBox.type = "checkbox";
    keepBox.checked = !savedCv;
    keepRow.append(keepBox, el("span", "", savedCv ? "Replace my saved CV with this one" : "Save this CV to my profile for next time"));
    dropzone.closest(".form-group").append(keepRow);

    // Message counter
    const msgCount = document.getElementById("msgCount");
    f.message.addEventListener("input", () => (msgCount.textContent = f.message.value.length));
    [f.cv].forEach((x) => x.addEventListener("change", () => setFieldError(x, "")));
    confirmBox.addEventListener("change", () => confirmError(""));

    function confirmError(text) {
        const group = confirmBox.closest(".form-group");
        let err = group.querySelector(".field-error");
        if (!err) {
            err = el("span", "field-error");
            group.append(err);
        }
        err.textContent = text;
    }

    function validate() {
        let ok = true;
        const bad = (input, msg) => {
            setFieldError(input, msg);
            ok = false;
        };

        if (f.fullname.value.trim().length < 2) bad(f.fullname, "Please enter your full name.");
        if (!isValidEmail(f.email.value.trim())) bad(f.email, "Please enter a valid email address.");

        // Nigerian numbers: 08012345678, +2348012345678 or 2348012345678
        const phone = f.phone.value.replace(/[\s-]/g, "");
        if (!/^(\+?234|0)[789]\d{9}$/.test(phone)) bad(f.phone, "Enter a valid Nigerian phone number, like 08012345678.");

        if (f.institution.value.trim().length < 2) bad(f.institution, "Please enter your institution.");
        if (f.course.value.trim().length < 2) bad(f.course, "Enter your course of study.");
        if (f.level.value.trim().length < 2) bad(f.level, "Enter your level, e.g. 300 Level or ND 2.");

        const file = f.cv.files[0];
        if (!file && !savedCv) {
            bad(f.cv, "Please attach your CV.");
        } else if (file) {
            const name = file.name.toLowerCase();
            if (!CV_TYPES.some((ext) => name.endsWith(ext))) bad(f.cv, "The CV must be a PDF or Word file.");
            else if (file.size > MAX_CV_BYTES) bad(f.cv, "The CV is too big. Keep it under 500 KB.");
        }

        if (!confirmBox.checked) {
            confirmError("Please confirm your information is correct.");
            ok = false;
        }
        return ok;
    }

    function readFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(file);
        });
    }

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        clearErrors(form);
        if (!validate()) return;

        setLoading(submitBtn, true, "Sending...");

        try {
            // Check again in case it was submitted in another tab
            if (findMyApplication(opp.id)) throw new Error("duplicate");

            const file = f.cv.files[0];
            const cvNow = file ? { name: file.name, data: await readFile(file) } : savedCv;
            const application = {
                id: Date.now(),
                oppId: opp.id,
                oppTitle: opp.title,
                orgName: opp.orgName,
                orgEmail: opp.postedBy, // kept so the company's past interns survive if the listing is deleted
                oppType: opp.type,
                applicantEmail: account.email, // the account that applied
                fullName: f.fullname.value.trim(),
                email: f.email.value.trim().toLowerCase(),
                phone: f.phone.value.trim(),
                institution: f.institution.value.trim(),
                course: f.course.value.trim(),
                level: f.level.value.trim(),
                cvName: cvNow.name,
                cvData: cvNow.data,
                message: f.message.value.trim(),
                appliedAt: new Date().toISOString(),
                status: "submitted",
            };

            const all = getApplications();
            all.push(application);
            saveApplications(all); // throws if the browser storage is full

            // Remember the student's details (and CV, if they asked) on their profile
            const users = getUsers();
            const me = users.find((u) => u.email === account.email);
            if (me) {
                me.studentProfile = Object.assign({}, me.studentProfile, {
                    phone: application.phone,
                    institution: application.institution,
                    course: application.course,
                    level: application.level,
                });
                if (file && keepBox.checked) me.cv = { name: cvNow.name, data: cvNow.data, updatedAt: new Date().toISOString() };
                try {
                    saveUsers(users);
                } catch {
                    /* storage full: the application itself is already saved */
                }
            }

            showMessage(
                root,
                "Application sent!",
                "Your application for " + opp.title + " at " + opp.orgName + " has been submitted. Good luck!",
                [findBtn(), link("Go to home", "index.html", "btn btn-outline")],
                true
            );
            window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (err) {
            console.error(err);
            const msg =
                err.message === "duplicate"
                    ? "You've already applied for this opportunity."
                    : "We couldn't save your application. Try a smaller CV file and try again.";
            showFormMessage(form, msg, "error");
            setLoading(submitBtn, false);
        }
    });
}

document.addEventListener("DOMContentLoaded", initApply);