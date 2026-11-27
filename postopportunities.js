// postopportunity.js - load after auth.js and opportunities.js
// Needs getCurrentAccount() in auth.js and the role/orgStatus fields from signup.
const COURSE_GROUPS = [
    {
        label: "Sciences", courses: [
            "Biochemistry",
            "Microbiology",
            "Physics",
            "Chemistry",
            "Mathematics",
            "Statistics",
            "Geology",
            "Zoology",
            "Botany",
            "Science Laboratory Technology",
        ]
    },
    {
        label: "Engineering & Technology", courses: [
            "Computer Engineering",
            "Electrical/Electronic Engineering",
            "Mechanical Engineering",
            "Civil Engineering",
            "Chemical Engineering",
            "Petroleum Engineering",
            "Agricultural Engineering",
            "Industrial/Production Engineering",
            "Mechatronics Engineering",
        ]
    },
    {
        label: "Computing and Information Technology", courses: [
            "Computer Science",
            "Cyber Security",
            "Data Science",
            "Information Technology",
            "Information System",
            "Software Engineering",
        ]
    },
    {
        label: "Management & Social Sciences", courses: [
            "Accounting",
            "Business Administration",
            "Economics",
            "Banking and Finance",
            "Marketing",
            "Political Science",
            "Sociology",
            "Public Administration",
            "Mass Communication",
            "International Relations",
        ]
    },
    {
        label: "Health & Medical Sciences", courses: [
            "Medicine and Surgery",
            "Nursing Science",
            "Pharmacy",
            "Physiotherapy",
            "Public Health",
            "Medical Laboratory Science",
            "Dentistry",
            "Radiography",
        ]
    },
    {
        label: "Law & Education", courses: [
            "Law",
            "Education",
            "Guidance and Counselling",
        ]
    },
    {
        label: "Agriculture & Environmental Sciences", courses: [
            "Agricultural Science",
            "Animal Science",
            "Crop Science",
            "Architecture",
            "Urban and Regional Planning",
            "Estate Management",
            "Environmental Management",
            "Surveying and Geoinformatics",
        ]
    },
    {
        label: "Arts & Humanities", courses: [
            "English Language",
            "History",
            "Theatre Arts",
            "Linguistics",
            "Religious Studies",
            "Philosophy",
        ]
    },
];

const form = document.querySelector("form");
const submitBtn = form.querySelector("button[type='submit']");

const f = {
    orgName: document.getElementById("orgName"),
    title: document.getElementById("oppTitle"),
    location: document.getElementById("location"),
    address: document.getElementById("address"),
    oppType: document.getElementById("oppType"),
    course: document.getElementById("course"),
    description: document.getElementById("description"),
    eligibility: document.getElementById("eligibility"),
    duration: document.getElementById("duration"),
    deadline: document.getElementById("deadline"),
    applyInfo: document.getElementById("applyInfo"),
    feeType: document.getElementById("feeType"),
    feeAmount: document.getElementById("feeAmount"),
    feeReason: document.getElementById("feeReason"),
};
const feeAmountGroup = document.getElementById("feeAmountGroup");
const feeReasonGroup = document.getElementById("feeReasonGroup");

// ---------- Field of study dropdown ----------

function fillCourses() {
    const any = document.createElement("option");
    any.value = "Any";
    any.textContent = "Any field of study (open to all)";
    f.course.append(any);

    COURSE_GROUPS.forEach((group) => {
        const optgroup = document.createElement("optgroup");
        optgroup.label = group.label;
        group.courses.forEach((name) => {
            const opt = document.createElement("option");
            opt.value = name;
            opt.textContent = name;
            optgroup.append(opt);
        });
        f.course.append(optgroup);
    });
}
fillCourses();

// ---------- Who is allowed to post ----------

function checkAccess() {
    const account = getCurrentAccount();
    if (!account)
        return { ok: false, msg: "Please log in with an organization account to post an opportunity." };
    if (account.role !== "organization")
        return { ok: false, msg: "Only registered organizations can post opportunities." };
    if (account.orgStatus === "info_needed")
        return { ok: false, msg: "We need more information before you can post. Open your Profile to see what to send." };
    if (account.orgStatus === "pending")
        return { ok: false, msg: "Your organization is awaiting verification. You can post once it is approved." };
    if (account.orgStatus !== "verified")
        return { ok: false, msg: "Your organization could not be verified. Open your Profile to see why." };
    return { ok: true, account };
}

const access = checkAccess();
if (!access.ok) {
    // Hide the form and explain why
    form.hidden = true;
    const notice = document.createElement("div");
    notice.className = "form-message error";
    notice.textContent = access.msg;
    form.before(notice);
} else {
    // Lock the organization name to the verified account so nobody posts as another company
    f.orgName.value = access.account.orgName;
    f.orgName.readOnly = true;
}

// ---------- Edit mode: postopportunities.html?edit=<id> ----------

const editId = new URLSearchParams(window.location.search).get("edit");
let editing = null;
if (access.ok && editId) {
    editing = getOpportunities().find(
        (o) => String(o.id) === editId && o.postedBy === access.account.email
    );
    if (!editing) {
        form.hidden = true;
        const notice = document.createElement("div");
        notice.className = "form-message error";
        notice.textContent = "That listing was not found, or it isn't yours to edit.";
        form.before(notice);
    }
}

// New listings start with the company's own address (they can change it)
if (access.ok && !editId && access.account.address) f.address.value = access.account.address;

function fillFormFrom(o) {
    f.title.value = o.title;
    f.location.value = o.location;
    f.address.value = o.address || "";
    f.oppType.value = o.type;
    f.course.value = o.course;
    f.description.value = o.description;
    f.eligibility.value = o.eligibility;
    f.duration.value = o.duration;
    f.deadline.value = o.deadline;
    f.applyInfo.value = o.applyInfo;
    f.feeType.value = o.feeType;
    f.feeAmount.value = o.feeAmount || "";
    f.feeReason.value = o.feeReason || "";
    updateFeeFields();
    document.querySelector(".auth-title").textContent = "Edit Opportunity";
    document.querySelector(".auth-subtitle").textContent =
        "Changes are checked again before they go live. Students who already applied keep their applications.";
    submitBtn.textContent = "Save changes";
}

clearOnInput(form);

// Selects don't fire "input" in every browser, so clear their errors on change too
[f.location, f.oppType, f.course, f.feeType, f.deadline].forEach((el) => {
    el.addEventListener("change", () => setFieldError(el, ""));
});

// ---------- Fee fields ----------

function updateFeeFields() {
    const paid = f.feeType.value === "paid";
    feeAmountGroup.hidden = !paid;
    feeReasonGroup.hidden = !paid;
    if (!paid) {
        f.feeAmount.value = "";
        f.feeReason.value = "";
        setFieldError(f.feeAmount, "");
        setFieldError(f.feeReason, "");
    }
}
f.feeType.addEventListener("change", updateFeeFields);
if (editing) fillFormFrom(editing);

// ---------- Validation ----------

function todayString() {
    const d = new Date();
    return (
        d.getFullYear() +
        "-" +
        String(d.getMonth() + 1).padStart(2, "0") +
        "-" +
        String(d.getDate()).padStart(2, "0")
    );
}

function validate() {
    let valid = true;
    const fail = (el, msg) => {
        setFieldError(el, msg);
        valid = false;
    };

    if (f.orgName.value.trim().length < 2) fail(f.orgName, "Enter the organization name.");
    if (f.title.value.trim().length < 3) fail(f.title, "Enter the opportunity title.");
    if (!f.location.value) fail(f.location, "Select a state.");
    if (f.address.value.trim().length < 8) fail(f.address, "Enter the address where students will report.");
    if (!f.oppType.value) fail(f.oppType, "Select the opportunity type.");
    if (!f.course.value) fail(f.course, "Select the relevant field of study.");
    if (f.description.value.trim().length < 30)
        fail(f.description, "Describe the role in at least 30 characters.");
    if (f.eligibility.value.trim().length < 10)
        fail(f.eligibility, "Say who is eligible (at least 10 characters).");
    if (!f.duration.value.trim()) fail(f.duration, "Enter the duration, e.g. 6 months.");

    if (!f.deadline.value) {
        fail(f.deadline, "Pick an application deadline.");
    } else if (f.deadline.value < todayString()) {
        fail(f.deadline, "The deadline can't be in the past.");
    }

    if (f.applyInfo.value.trim().length < 10)
        fail(f.applyInfo, "Tell students how to apply (at least 10 characters).");

    if (!f.feeType.value) {
        fail(f.feeType, "Please say whether students pay.");
    } else if (f.feeType.value === "paid") {
        if (!f.feeAmount.value || Number(f.feeAmount.value) <= 0)
            fail(f.feeAmount, "Enter the amount students will pay.");
        if (f.feeReason.value.trim().length < 5)
            fail(f.feeReason, "Explain what the fee covers.");
    }

    return valid;
}

// ---------- Submit ----------

form.addEventListener("submit", (e) => {
    e.preventDefault();

    // Re-check on submit, in case the session or verification changed
    const check = checkAccess();
    if (!check.ok) {
        showFormMessage(form, check.msg, "error");
        return;
    }

    clearErrors(form);

    if (!validate()) {
        showFormMessage(form, "Please fix the highlighted fields.", "error");
        return;
    }

    const paid = f.feeType.value === "paid";
    const opp = {
        id: Date.now(),
        orgName: check.account.orgName,
        title: f.title.value.trim(),
        location: f.location.value,
        address: f.address.value.trim(),
        type: f.oppType.value,
        course: f.course.value,
        description: f.description.value.trim(),
        eligibility: f.eligibility.value.trim(),
        duration: f.duration.value.trim(),
        deadline: f.deadline.value,
        applyInfo: f.applyInfo.value.trim(),
        feeType: f.feeType.value,
        feeAmount: paid ? Number(f.feeAmount.value) : 0,
        feeReason: paid ? f.feeReason.value.trim() : "",
        postedBy: check.account.email,
        createdAt: new Date().toISOString(),
    };

    if (editing) opp.id = editing.id;
    const result = screenOpportunity(opp, editing ? editing.id : undefined);

    // Rejected listings are not saved; the company is told why and can fix it
    if (result.status === "rejected") {
        showFormMessage(
            form,
            "This listing can't be posted. " + result.reasons.join("; ") + ". Please edit it and try again.",
            "error"
        );
        return;
    }

    opp.status = result.status;
    opp.reviewNotes = result.reasons;

    const list = getOpportunities();
    if (editing) {
        opp.createdAt = editing.createdAt;
        opp.editedAt = new Date().toISOString();
        const at = list.findIndex((o) => Number(o.id) === Number(editing.id));
        list[at] = opp;
        saveOpportunities(list);
        const msg =
            result.status === "approved"
                ? "Saved. Your opportunity is live with the changes."
                : "Saved. Your listing is back In Review (" + result.reasons.join("; ") + ").";
        showFormMessage(form, msg, "success");
        setTimeout(() => (window.location.href = "profile.html"), 1500);
        return;
    }
    list.push(opp);
    saveOpportunities(list);

    if (result.status === "approved") {
        showFormMessage(form, "Your opportunity has been approved and is now live.", "success");
    } else {
        showFormMessage(
            form,
            "Submitted! Your listing is Pending Review (" + result.reasons.join("; ") + ").",
            "success"
        );
    }

    form.reset();
    f.orgName.value = check.account.orgName; // reset() clears it, so put it back
    updateFeeFields();
});