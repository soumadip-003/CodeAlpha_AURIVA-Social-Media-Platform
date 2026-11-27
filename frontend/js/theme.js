/* ==========================================
   AURIVA GLOBAL THEME
========================================== */

(() => {
    const STORAGE_KEY = "aurivaSettings";

    function getSavedTheme() {
        try {
            const settings = JSON.parse(
                localStorage.getItem(STORAGE_KEY) || "{}"
            );

            return settings.theme === "light" ? "light" : "dark";
        } catch (error) {
            return "dark";
        }
    }

    function applyTheme(theme) {
        const selectedTheme = theme === "light" ? "light" : "dark";

        document.documentElement.classList.toggle(
            "light-theme",
            selectedTheme === "light"
        );

        document.documentElement.dataset.theme = selectedTheme;

        if (document.body) {
            document.body.classList.toggle(
                "light-theme",
                selectedTheme === "light"
            );
        }

        return selectedTheme;
    }

    function setTheme(theme) {
        const selectedTheme = applyTheme(theme);

        try {
            const settings = JSON.parse(
                localStorage.getItem(STORAGE_KEY) || "{}"
            );

            settings.theme = selectedTheme;

            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(settings)
            );
        } catch (error) {
            console.error("Theme Storage Error:", error);
        }
    }

    // Apply saved theme immediately, before page rendering.
    applyTheme(getSavedTheme());

    // Make theme functions available to every page.
    window.AURIVATheme = {
        apply: applyTheme,
        set: setTheme,
        get: getSavedTheme
    };

    // Apply the same class to body when it becomes available.
    document.addEventListener("DOMContentLoaded", () => {
        applyTheme(getSavedTheme());
    });
})();