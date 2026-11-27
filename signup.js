// signup.js - load after auth.js
const form = document.querySelector("form");
const submitBtn = form.querySelector("button[type='submit']");
const role = document.getElementById("role");
const fullname = document.getElementById("fullname");
const orgName = document.getElementById("orgName");
const rcNumber = document.getElementById("rcNumber");
const website = document.getElementById("website");
const orgPhone = document.getElementById("orgPhone");
const orgAddress = document.getElementById("orgAddress");
const logoInput = document.getElementById("logo");
const aboutInput = document.getElementById("about");
const MAX_LOGO_BYTES = 200 * 1024;
const email = document.getElementById("email");
const password = document.getElementById("password");
const confirmPassword = document.getElementById("confirm-password");
const terms = form.querySelector(".checkbox input[type='checkbox']");


// ---------- Organization checks (kept the same in signup.js and admin.js) ----------
const PERSONAL_DOMAINS = ["gmail.com", "yahoo.com", "ymail.com", "hotmail.com", "outlook.com", "live.com", "icloud.com", "aol.com", "proton.me", "protonmail.com", "mail.com"];

// "https://www.acme.com.ng/about" -> "acme.com.ng" (or "" if it isn't a valid web address)
function websiteHost(url) {
    try {
        const u = new URL(/^https?:\/\//i.test(url) ? url : "https://" + url);
        const host = u.hostname.toLowerCase().replace(/^www\./, "");
        return host.includes(".") ? host : "";
    } catch {
        return "";
    }
}

function emailDomain(email) {
    return String(email || "").split("@")[1]?.toLowerCase() || "";
}

function isPersonalEmail(email) {
    return PERSONAL_DOMAINS.includes(emailDomain(email));
}

// true when the email ends in the company's own website domain (hr@acme.com.ng for acme.com.ng)
function emailMatchesWebsite(email, website) {
    const host = websiteHost(website);
    const dom = emailDomain(email);
    return !!host && !!dom && (dom === host || dom.endsWith("." + host));
}

setupPasswordToggles();
clearOnInput(form);

// Organization-only fields show only when "Organization" is picked
function updateRoleFields() {
    const isOrg = role.value === "organization";
    document.querySelectorAll(".org-only").forEach((g) => (g.hidden = !isOrg));
    document.getElementById("emailHint").hidden = !isOrg;
}
role.addEventListener("change", updateRoleFields);
updateRoleFields();

function showTermsError(message) {
    const group = terms.closest(".form-group");
    let error = group.querySelector(".field-error");
    if (!error) {
        error = document.createElement("span");
        error.className = "field-error";
        group.appendChild(error);
    }
    error.textContent = message;
}

terms.addEventListener("change", () => showTermsError(""));

function validate() {
    let valid = true;
    const emailValue = email.value.trim().toLowerCase();
    const isOrg = role.value === "organization";

    if (fullname.value.trim().length < 2) {
        setFieldError(fullname, "Please enter your full name.");
        valid = false;
    }

    if (isOrg) {
        if (orgName.value.trim().length < 2) {
            setFieldError(orgName, "Please enter your organization's name.");
            valid = false;
        }
        // RC followed by 5-8 digits, e.g. RC1234567 (BN/IT numbers also exist; this prototype accepts RC)
        if (!/^RC\s?-?\d{5,8}$/i.test(rcNumber.value.trim())) {
            setFieldError(rcNumber, "Enter a valid CAC number like RC1234567.");
            valid = false;
        }
    }

    const siteValue = website.value.trim();

    if (isOrg) {
        if (orgPhone.value.replace(/[^\d+]/g, "").length < 8) {
            setFieldError(orgPhone, "Enter the organization's phone number.");
            valid = false;
        }
        if (orgAddress.value.trim().length < 8) {
            setFieldError(orgAddress, "Enter the full office address.");
            valid = false;
        }
        if (siteValue && !websiteHost(siteValue)) {
            setFieldError(website, "That doesn't look like a website. Try www.technova.com.ng, or leave it blank.");
            valid = false;
        }
        if (logoInput.files[0]) {
            const lf = logoInput.files[0];
            if (!["image/png", "image/jpeg"].includes(lf.type)) {
                setFieldError(logoInput, "The logo must be a PNG or JPG image.");
                valid = false;
            } else if (lf.size > MAX_LOGO_BYTES) {
                setFieldError(logoInput, "That logo is too big. Keep it under 200 KB.");
                valid = false;
            }
        }
    }

    if (!isValidEmail(emailValue)) {
        setFieldError(email, "Please enter a valid email address.");
        valid = false;
    } else if (isOrg && isPersonalEmail(emailValue)) {
        setFieldError(email, "Use your organization's work email, not a personal one like Gmail or Yahoo.");
        valid = false;
    } else if (findUserByEmail(emailValue)) {
        setFieldError(email, "An account with this email already exists.");
        valid = false;
    }

    if (password.value.length < 8) {
        setFieldError(password, "Password must be at least 8 characters.");
        valid = false;
    } else if (!/[A-Za-z]/.test(password.value) || !/\d/.test(password.value)) {
        setFieldError(password, "Use at least one letter and one number.");
        valid = false;
    }

    if (confirmPassword.value !== password.value) {
        setFieldError(confirmPassword, "Passwords do not match.");
        valid = false;
    }

    if (!terms.checked) {
        showTermsError("You must agree to the Terms and Privacy Policy.");
        valid = false;
    }

    return valid;
}

function readAsDataUrl(file) {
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

    setLoading(submitBtn, true, "Creating account...");

    try {
        const users = getUsers();
        const isOrg = role.value === "organization";
        const user = {
            id: Date.now(),
            fullName: fullname.value.trim(),
            email: email.value.trim().toLowerCase(),
            passwordHash: await hashPassword(password.value),
            role: role.value,
            createdAt: new Date().toISOString(),
        };
        if (isOrg) {
            user.orgName = orgName.value.trim();
            user.rcNumber = rcNumber.value.trim().toUpperCase().replace(/[\s-]/g, "");
            user.phone = orgPhone.value.trim();
            user.address = orgAddress.value.trim();
            user.website = website.value.trim() ? websiteHost(website.value.trim()) : "";
            user.about = aboutInput.value.trim();
            user.logo = logoInput.files[0] ? await readAsDataUrl(logoInput.files[0]) : "";
            user.submittedAt = new Date().toISOString();
            user.orgStatus = "pending"; // an admin verifies the CAC number before they can post
        }
        users.push(user);
        saveUsers(users);

        showFormMessage(form, "Account created! Redirecting to login...", "success");
        setTimeout(() => (window.location.href = "login.html"), 1200);
    } catch (err) {
        console.error(err);
        showFormMessage(form, "Something went wrong. Please try again.", "error");
        setLoading(submitBtn, false);
    }
});