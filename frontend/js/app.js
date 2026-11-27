
(function () {
    "use strict";

    const API_BASE_URL = "http://localhost:5000/api/auth";

    // ==========================================
    // DOM ELEMENTS
    // ==========================================

    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");

    const loginTab = document.getElementById("loginTab");
    const registerTab = document.getElementById("registerTab");

    const formHeading = document.getElementById("formHeading");
    const formDescription = document.getElementById("formDescription");

    const messageBox = document.getElementById("messageBox");
    const switchText = document.getElementById("switchText");

    const authContent = document.getElementById("authContent");
    const dashboardPreview = document.getElementById("dashboardPreview");

    const userWelcome = document.getElementById("userWelcome");
    const userDetails = document.getElementById("userDetails");

    const loginBtn = document.getElementById("loginBtn");
    const registerBtn = document.getElementById("registerBtn");

    const logoutBtn = document.getElementById("logoutBtn");


    // ==========================================
    // CHECK AUTH PAGE
    // ==========================================

    const isAuthPage = Boolean(
        loginForm &&
        registerForm &&
        loginTab &&
        registerTab &&
        formHeading &&
        formDescription &&
        switchText
    );


    // ==========================================
    // SIDEBAR HELPERS
    // ==========================================

    function loadSidebar() {
        if (typeof window.initAurivaSidebar === "function") {
            window.initAurivaSidebar();
        }
    }

    function hideSidebar() {
        if (typeof window.removeAurivaSidebar === "function") {
            window.removeAurivaSidebar();
        }
    }


    // ==========================================
    // SHOW MESSAGE
    // ==========================================

    function showMessage(message, type = "error") {
        if (!messageBox) return;

        messageBox.textContent = message;
        messageBox.className = `message-box ${type}`;
        messageBox.hidden = false;
    }

    function clearMessage() {
        if (!messageBox) return;

        messageBox.hidden = true;
        messageBox.textContent = "";
    }


    // ==========================================
    // SWITCH LOGIN / REGISTER
    // ==========================================

    function setMode(mode) {
        if (!isAuthPage) return;

        clearMessage();

        const isLogin = mode === "login";

        loginForm.hidden = !isLogin;
        registerForm.hidden = isLogin;

        loginTab.classList.toggle("active", isLogin);
        registerTab.classList.toggle("active", !isLogin);

        formHeading.textContent = isLogin
            ? "Welcome Back"
            : "Create Account";

        formDescription.textContent = isLogin
            ? "Sign in to continue your journey."
            : "Join AURIVA and start connecting.";

        switchText.innerHTML = isLogin
            ? `Don't have an account? <button type="button" id="switchToRegister">Sign up</button>`
            : `Already have an account? <button type="button" id="switchToLogin">Sign in</button>`;
    }


    // ==========================================
    // AUTH TAB EVENTS
    // ==========================================

    if (isAuthPage) {
        loginTab.addEventListener("click", () => {
            setMode("login");
        });

        registerTab.addEventListener("click", () => {
            setMode("register");
        });

        switchText.addEventListener("click", (event) => {
            if (event.target.id === "switchToRegister") {
                setMode("register");
            }

            if (event.target.id === "switchToLogin") {
                setMode("login");
            }
        });
    }


    // ==========================================
    // API REQUEST
    // ==========================================

    async function sendAuthRequest(endpoint, data) {
        const response = await fetch(`${API_BASE_URL}/${endpoint}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data)
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Something went wrong.");
        }

        return result;
    }


    // ==========================================
    // SAVE LOGIN DATA
    // ==========================================

    function saveUserSession(result) {
        if (!result.token || !result.user) {
            throw new Error("Authentication response is incomplete.");
        }

        localStorage.setItem("aurivaToken", result.token);
        localStorage.setItem("aurivaUser", JSON.stringify(result.user));

        showDashboard(result.user);
    }


    // ==========================================
    // SHOW LOGGED-IN SCREEN
    // ==========================================

    function showDashboard(user) {
        if (authContent && dashboardPreview) {
            authContent.hidden = true;
            dashboardPreview.hidden = false;

            if (userWelcome) {
                userWelcome.textContent = `Welcome, ${user.name}!`;
            }

            if (userDetails) {
                userDetails.textContent =
                    `@${user.username} · You are now signed in to AURIVA.`;
            }
        }

        // Load sidebar if available
        loadSidebar();
    }


    // ==========================================
    // LOGIN
    // ==========================================

    if (loginForm) {
        loginForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            clearMessage();

            const emailInput = document.getElementById("loginEmail");
            const passwordInput = document.getElementById("loginPassword");

            if (!emailInput || !passwordInput || !loginBtn) {
                showMessage("Login form elements are missing.");
                return;
            }

            const email = emailInput.value.trim();
            const password = passwordInput.value;

            loginBtn.disabled = true;
            loginBtn.textContent = "Signing in...";

            try {
                const result = await sendAuthRequest("login", {
                    email,
                    password
                });

                saveUserSession(result);

            } catch (error) {
                showMessage(error.message);

            } finally {
                loginBtn.disabled = false;
                loginBtn.innerHTML = 'Sign In <span>→</span>';
            }
        });
    }


    // ==========================================
    // REGISTER
    // ==========================================

    if (registerForm) {
        registerForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            clearMessage();

            const nameInput = document.getElementById("registerName");
            const usernameInput = document.getElementById("registerUsername");
            const emailInput = document.getElementById("registerEmail");
            const passwordInput = document.getElementById("registerPassword");

            if (
                !nameInput ||
                !usernameInput ||
                !emailInput ||
                !passwordInput ||
                !registerBtn
            ) {
                showMessage("Registration form elements are missing.");
                return;
            }

            const name = nameInput.value.trim();
            const username = usernameInput.value.trim();
            const email = emailInput.value.trim();
            const password = passwordInput.value;

            if (password.length < 8) {
                showMessage("Password must be at least 8 characters.");
                return;
            }

            registerBtn.disabled = true;
            registerBtn.textContent = "Creating account...";

            try {
                const result = await sendAuthRequest("register", {
                    name,
                    username,
                    email,
                    password
                });

                saveUserSession(result);

            } catch (error) {
                showMessage(error.message);

            } finally {
                registerBtn.disabled = false;
                registerBtn.innerHTML = 'Create Account <span>→</span>';
            }
        });
    }


    // ==========================================
    // LOGOUT
    // ==========================================

    if (logoutBtn) {
        logoutBtn.addEventListener("click", (event) => {
            event.preventDefault();

            localStorage.removeItem("aurivaToken");
            localStorage.removeItem("aurivaUser");

            hideSidebar();

            if (dashboardPreview) {
                dashboardPreview.hidden = true;
            }

            if (authContent) {
                authContent.hidden = false;
            }

            if (loginForm) {
                loginForm.reset();
            }

            if (registerForm) {
                registerForm.reset();
            }

            if (isAuthPage) {
                setMode("login");
            } else {
                window.location.href = "index.html";
            }
        });
    }


    // ==========================================
    // CHECK EXISTING SESSION
    // ==========================================

    function checkExistingSession() {
        const token = localStorage.getItem("aurivaToken");
        const savedUser = localStorage.getItem("aurivaUser");

        if (!token || !savedUser) {
            if (isAuthPage) {
                hideSidebar();
            }
            return;
        }

        try {
            const user = JSON.parse(savedUser);

            if (!user || typeof user !== "object") {
                throw new Error("Invalid saved user data.");
            }

            showDashboard(user);

        } catch (error) {
            localStorage.removeItem("aurivaToken");
            localStorage.removeItem("aurivaUser");

            if (isAuthPage) {
                hideSidebar();
            }
        }
    }


    // ==========================================
    // INITIALIZE APP
    // ==========================================

    if (isAuthPage) {
        setMode("login");
    }

    checkExistingSession();

})();
