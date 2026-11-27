
/* ==========================================
   AURIVA SETTINGS
   Backend Connected Version
========================================== */

const API_BASE_URL = "http://localhost:5000/api";

const SETTINGS_STORAGE_KEY = "aurivaSettings";

const settingsToast = document.getElementById("settingsToast");

let toastTimer;
let savedSettings = {};
let settingsLoaded = false;


// ==========================================
// TOAST
// ==========================================

function showSettingsToast(message) {
    if (!settingsToast) return;

    settingsToast.textContent = message;
    settingsToast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        settingsToast.classList.remove("show");
    }, 2500);
}


// ==========================================
// LOCAL STORAGE
// ==========================================

function getSettings() {
    try {
        return JSON.parse(
            localStorage.getItem(SETTINGS_STORAGE_KEY)
        ) || {};
    } catch {
        return {};
    }
}

function saveSettings(settings) {
    localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(settings)
    );
}


// ==========================================
// AUTHENTICATION
// ==========================================

function getToken() {
    return localStorage.getItem("aurivaToken");
}

function checkAuthentication() {
    const token = getToken();

    if (!token) {
        window.location.href = "index.html";
        return false;
    }

    return true;
}


// ==========================================
// API REQUEST HELPER
// ==========================================

async function apiRequest(endpoint, options = {}) {
    const token = getToken();

    if (!token) {
        window.location.href = "index.html";
        throw new Error("Please log in again.");
    }

    const headers = {
        Authorization: `Bearer ${token}`,
        ...options.headers
    };

    if (options.body && !(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(
        `${API_BASE_URL}${endpoint}`,
        {
            ...options,
            headers
        }
    );

    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
        localStorage.removeItem("aurivaToken");
        localStorage.removeItem("aurivaUser");

        window.location.href = "index.html";

        throw new Error("Session expired. Please log in again.");
    }

    if (!response.ok || data.success === false) {
        throw new Error(
            data.message || "Something went wrong."
        );
    }

    return data;
}


// ==========================================
// SETTINGS NAVIGATION
// ==========================================

const settingsNavItems = document.querySelectorAll(
    ".settings-nav-item"
);

const settingsSections = document.querySelectorAll(
    ".settings-section"
);

function openSettingsSection(sectionName) {
    const targetSection = document.getElementById(sectionName);

    if (!targetSection) return;

    settingsSections.forEach(section => {
        section.classList.remove("active");
    });

    settingsNavItems.forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.section === sectionName
        );
    });

    targetSection.classList.add("active");
}

settingsNavItems.forEach(button => {
    button.addEventListener("click", () => {
        openSettingsSection(button.dataset.section);
    });
});

document.querySelectorAll("[data-section-link]").forEach(button => {
    button.addEventListener("click", () => {
        openSettingsSection(button.dataset.sectionLink);
    });
});


// ==========================================
// DOM ELEMENTS
// ==========================================

const fullNameInput = document.getElementById("fullName");
const usernameInput = document.getElementById("username");
const emailInput = document.getElementById("email");
const bioInput = document.getElementById("bio");

const accountForm = document.getElementById("accountForm");

const privateAccount = document.getElementById("privateAccount");
const activityStatus = document.getElementById("activityStatus");

const passwordForm = document.getElementById("passwordForm");

const currentPasswordInput = document.getElementById("currentPassword");
const newPasswordInput = document.getElementById("newPassword");
const confirmPasswordInput = document.getElementById("confirmPassword");


// ==========================================
// LOAD SETTINGS FROM BACKEND
// ==========================================

async function loadSettings() {
    try {
        const data = await apiRequest("/users/settings");

        if (!data.settings) {
            throw new Error("Invalid settings response.");
        }

        const settings = data.settings;

        savedSettings = {
            account: settings.account || {},

            privateAccount:
                settings.privacy?.isPrivate ?? false,

            activityStatus:
                settings.privacy?.activityStatus ?? true,

            notifications: {
                likes: settings.notifications?.likes ?? true,
                comments: settings.notifications?.comments ?? true,
                follows: settings.notifications?.follows ?? true,
                messages: settings.notifications?.messages ?? true
            },

            theme: settings.appearance?.theme || "dark"
        };

        saveSettings(savedSettings);

        applyAccountSettings();
        applyPrivacySettings();
        applyNotificationSettings();
        applyTheme(savedSettings.theme);

        settingsLoaded = true;

    } catch (error) {
        console.error("Load Settings Error:", error);

        showSettingsToast(error.message);
    }
}


// ==========================================
// ACCOUNT SETTINGS
// ==========================================

function applyAccountSettings() {
    const account = savedSettings.account || {};

    if (fullNameInput) {
        fullNameInput.value = account.name || "";
    }

    if (usernameInput) {
        usernameInput.value = account.username || "";
    }

    if (emailInput) {
        emailInput.value = account.email || "";

        // Email update API is not available yet.
        emailInput.readOnly = true;
        emailInput.title = "Email address cannot be changed here.";
    }

    if (bioInput) {
        bioInput.value = account.bio || "";
    }
}


// ==========================================
// UPDATE ACCOUNT INFORMATION
// PUT /api/users/profile
// ==========================================

if (accountForm) {
    accountForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (!settingsLoaded) {
            showSettingsToast("Settings are still loading.");
            return;
        }

        const name = fullNameInput.value.trim();
        const username = usernameInput.value.trim();
        const bio = bioInput.value.trim();

        if (!name || !username) {
            showSettingsToast("Name and username are required.");
            return;
        }

        const submitButton = accountForm.querySelector(
            'button[type="submit"]'
        );

        if (submitButton) submitButton.disabled = true;

        try {
            const data = await apiRequest("/users/profile", {
                method: "PUT",
                body: JSON.stringify({
                    name,
                    username,
                    bio
                })
            });

            if (data.user) {
                savedSettings.account = {
                    ...savedSettings.account,
                    ...data.user
                };

                saveSettings(savedSettings);

                const cachedUser = JSON.parse(
                    localStorage.getItem("aurivaUser") || "{}"
                );

                localStorage.setItem(
                    "aurivaUser",
                    JSON.stringify({
                        ...cachedUser,
                        ...data.user
                    })
                );

                applyAccountSettings();
            }

            showSettingsToast(
                data.message || "Account updated successfully."
            );

        } catch (error) {
            console.error("Account Update Error:", error);

            showSettingsToast(error.message);

        } finally {
            if (submitButton) submitButton.disabled = false;
        }
    });
}


// ==========================================
// UPDATE SETTINGS API
// PUT /api/users/settings
// ==========================================

async function updateSettings(payload) {
    return await apiRequest("/users/settings", {
        method: "PUT",
        body: JSON.stringify(payload)
    });
}


// ==========================================
// PRIVACY SETTINGS
// ==========================================

function applyPrivacySettings() {
    if (privateAccount) {
        privateAccount.checked =
            savedSettings.privateAccount ?? false;
    }

    if (activityStatus) {
        activityStatus.checked =
            savedSettings.activityStatus ?? true;
    }
}


// PRIVATE ACCOUNT

if (privateAccount) {
    privateAccount.addEventListener("change", async () => {
        if (!settingsLoaded) return;

        const previousValue = savedSettings.privateAccount;
        const selectedValue = privateAccount.checked;

        privateAccount.disabled = true;

        try {
            await updateSettings({
                isPrivate: selectedValue
            });

            savedSettings.privateAccount = selectedValue;

            saveSettings(savedSettings);

            showSettingsToast(
                "Privacy preference saved."
            );

        } catch (error) {
            privateAccount.checked = previousValue;

            showSettingsToast(error.message);

        } finally {
            privateAccount.disabled = false;
        }
    });
}


// ACTIVITY STATUS

if (activityStatus) {
    activityStatus.addEventListener("change", async () => {
        if (!settingsLoaded) return;

        const previousValue = savedSettings.activityStatus;
        const selectedValue = activityStatus.checked;

        activityStatus.disabled = true;

        try {
            await updateSettings({
                activityStatus: selectedValue
            });

            savedSettings.activityStatus = selectedValue;

            saveSettings(savedSettings);

            showSettingsToast(
                "Activity preference saved."
            );

        } catch (error) {
            activityStatus.checked = previousValue;

            showSettingsToast(error.message);

        } finally {
            activityStatus.disabled = false;
        }
    });
}


// ==========================================
// NOTIFICATION PREFERENCES
// ==========================================

function applyNotificationSettings() {
    document.querySelectorAll("[data-preference]").forEach(input => {
        const preference = input.dataset.preference;

        input.checked =
            savedSettings.notifications?.[preference] ?? true;
    });
}


document.querySelectorAll("[data-preference]").forEach(input => {
    input.addEventListener("change", async () => {
        if (!settingsLoaded) return;

        const preference = input.dataset.preference;

        const previousValue =
            savedSettings.notifications?.[preference] ?? true;

        const selectedValue = input.checked;

        input.disabled = true;

        try {
            await updateSettings({
                notificationPreferences: {
                    [preference]: selectedValue
                }
            });

            savedSettings.notifications[preference] =
                selectedValue;

            saveSettings(savedSettings);

            showSettingsToast(
                "Notification preference saved."
            );

        } catch (error) {
            input.checked = previousValue;

            showSettingsToast(error.message);

        } finally {
            input.disabled = false;
        }
    });
});


// ==========================================
// APPEARANCE
// ==========================================

function applyTheme(theme) {

    if (window.AURIVATheme) {
        window.AURIVATheme.apply(theme);
    } else {
        document.body.classList.toggle(
            "light-theme",
            theme === "light"
        );
    }

    document.querySelectorAll(".theme-option").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.theme === theme
        );
    });
}

// Theme selection

document.querySelectorAll(".theme-option").forEach(button => {
    button.addEventListener("click", async () => {
        if (!settingsLoaded) return;

        const selectedTheme = button.dataset.theme;
        const previousTheme = savedSettings.theme || "dark";

        if (selectedTheme === previousTheme) return;

        document.querySelectorAll(".theme-option").forEach(option => {
            option.disabled = true;
        });

        try {
            await updateSettings({
                theme: selectedTheme
            });

            savedSettings.theme = selectedTheme;

            saveSettings(savedSettings);

            applyTheme(selectedTheme);

            showSettingsToast(
                `${selectedTheme === "dark" ? "Dark" : "Light"} mode applied.`
            );

        } catch (error) {
            applyTheme(previousTheme);

            showSettingsToast(error.message);

        } finally {
            document.querySelectorAll(".theme-option").forEach(option => {
                option.disabled = false;
            });
        }
    });
});


// ==========================================
// CHANGE PASSWORD
// PUT /api/users/change-password
// ==========================================

if (passwordForm) {
    passwordForm.addEventListener("submit", async event => {
        event.preventDefault();

        const currentPassword = currentPasswordInput.value;
        const newPassword = newPasswordInput.value;
        const confirmPassword = confirmPasswordInput.value;

        if (!currentPassword || !newPassword || !confirmPassword) {
            showSettingsToast("Please fill in all password fields.");
            return;
        }

        if (newPassword.length < 8) {
            showSettingsToast(
                "Password must contain at least 8 characters."
            );
            return;
        }

        if (newPassword !== confirmPassword) {
            showSettingsToast("New passwords do not match.");
            return;
        }

        if (currentPassword === newPassword) {
            showSettingsToast(
                "New password must be different from current password."
            );
            return;
        }

        const submitButton = passwordForm.querySelector(
            'button[type="submit"]'
        );

        if (submitButton) submitButton.disabled = true;

        try {
            const data = await apiRequest(
                "/users/change-password",
                {
                    method: "PUT",
                    body: JSON.stringify({
                        currentPassword,
                        newPassword,
                        confirmPassword
                    })
                }
            );

            passwordForm.reset();

            showSettingsToast(
                data.message || "Password changed successfully."
            );

        } catch (error) {
            console.error("Password Update Error:", error);

            showSettingsToast(error.message);

        } finally {
            if (submitButton) submitButton.disabled = false;
        }
    });
}


// ==========================================
// LOGOUT
// ==========================================

const logoutButton = document.getElementById("logoutButton");

if (logoutButton) {
    logoutButton.addEventListener("click", () => {
        const confirmed = confirm(
            "Are you sure you want to log out?"
        );

        if (!confirmed) return;

        localStorage.removeItem("aurivaToken");
        localStorage.removeItem("aurivaUser");
        localStorage.removeItem(SETTINGS_STORAGE_KEY);

        window.location.href = "index.html";
    });
}


// ==========================================
// DELETE ACCOUNT
// API NOT IMPLEMENTED YET
// ==========================================

const deleteAccountButton = document.getElementById(
    "deleteAccountButton"
);

if (deleteAccountButton) {
    deleteAccountButton.addEventListener("click", () => {
        showSettingsToast(
            "Account deletion is not available yet."
        );
    });
}


// ==========================================
// INITIALIZE SETTINGS
// ==========================================

async function initializeSettings() {
    if (!checkAuthentication()) return;

    // Prevent editing controls before backend settings load.
    if (accountForm) {
        accountForm.querySelectorAll("input, textarea, button").forEach(el => {
            if (el.type !== "email") el.disabled = true;
        });
    }

    if (privateAccount) privateAccount.disabled = true;
    if (activityStatus) activityStatus.disabled = true;

    document.querySelectorAll("[data-preference]").forEach(input => {
        input.disabled = true;
    });

    document.querySelectorAll(".theme-option").forEach(button => {
        button.disabled = true;
    });

    if (passwordForm) {
        passwordForm.querySelectorAll("input, button").forEach(el => {
            el.disabled = true;
        });
    }

    await loadSettings();

    if (!settingsLoaded) return;

    if (accountForm) {
        accountForm.querySelectorAll("input, textarea, button").forEach(el => {
            if (el.type !== "email") el.disabled = false;
        });
    }

    if (privateAccount) privateAccount.disabled = false;
    if (activityStatus) activityStatus.disabled = false;

    document.querySelectorAll("[data-preference]").forEach(input => {
        input.disabled = false;
    });

    document.querySelectorAll(".theme-option").forEach(button => {
        button.disabled = false;
    });

    if (passwordForm) {
        passwordForm.querySelectorAll("input, button").forEach(el => {
            el.disabled = false;
        });
    }
}

initializeSettings();
