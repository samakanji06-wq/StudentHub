
const form = document.querySelector("form");
const submitBtn = form.querySelector("button[type='submit']");
const email = document.getElementById("email");
const password = document.getElementById("password");
const remember = form.querySelector(".checkbox input[type='checkbox']");

if (getCurrentUser()) {
    window.location.href = HOME_PAGE;
}

setupPasswordToggles();
clearOnInput(form);

form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors(form);

    const emailValue = email.value.trim().toLowerCase();
    let valid = true;

    if (!isValidEmail(emailValue)) {
        setFieldError(email, "Please enter a valid email address.");
        valid = false;
    }
    if (!password.value) {
        setFieldError(password, "Please enter your password.");
        valid = false;
    }
    if (!valid) return;

    setLoading(submitBtn, true, "Signing in...");

    try {
        const user = findUserByEmail(emailValue);
        const hash = await hashPassword(password.value);


        if (!user || user.passwordHash !== hash) {
            showFormMessage(form, "Incorrect email or password.", "error");
            setLoading(submitBtn, false);
            return;
        }

        const session = JSON.stringify({
            id: user.id,
            fullName: user.fullName,
            email: user.email,
        });

        (remember.checked ? localStorage : sessionStorage).setItem(SESSION_KEY, session);

        showFormMessage(form, "Login successful! Redirecting...", "success");
        setTimeout(() => (window.location.href = HOME_PAGE), 800);
    } catch (err) {
        console.error(err);
        showFormMessage(form, "Something went wrong. Please try again.", "error");
        setLoading(submitBtn, false);
    }
});