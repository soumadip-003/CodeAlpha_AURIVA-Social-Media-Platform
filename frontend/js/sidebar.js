
/* ==========================================
   AURIVA — REUSABLE SIDEBAR LOADER
========================================== */

let aurivaMessageBadgeTimer = null;


/* ==========================================
   INITIALIZE SIDEBAR
========================================== */

async function initAurivaSidebar() {

    const mount = document.getElementById("sidebarMount");

    if (!mount) return;

    const token = localStorage.getItem("aurivaToken");

    if (!token) {
        removeAurivaSidebar();
        return;
    }

    try {

        const response = await fetch("components/sidebar.html");

        if (!response.ok) {
            throw new Error("Unable to load sidebar.");
        }

        const sidebarHTML = await response.text();

        mount.innerHTML = sidebarHTML;
        mount.hidden = false;

        document.body.classList.add("has-auriva-sidebar");

        // Initialize Search
        initAurivaSearch();

        // Initialize Messages unread badge
        refreshAurivaMessageBadge();

        // Prevent duplicate polling intervals
        if (aurivaMessageBadgeTimer) {
            clearInterval(aurivaMessageBadgeTimer);
        }

        // Refresh unread count every 5 seconds
        aurivaMessageBadgeTimer = setInterval(() => {

            if (!document.hidden) {
                refreshAurivaMessageBadge();
            }

        }, 5000);


        // ==========================================
        // ACTIVE PAGE DETECTION
        // ==========================================

        const currentPage = window.location.pathname
            .split("/")
            .pop()
            .toLowerCase();

        let activePage = "home";

        if (
            currentPage === "profile.html" ||
            currentPage === "public-profile.html"
        ) {

            activePage = "profile";

        }

        else if (currentPage === "explore.html") {

            activePage = "explore";

        }

        else if (currentPage === "reels.html") {

            activePage = "reels";

        }

        else if (currentPage === "messages.html") {

            activePage = "messages";

        }

        else if (currentPage === "notifications.html") {

            activePage = "notifications";

        }

        else if (currentPage === "create-post.html") {

            activePage = "create";

        }

        else if (
            currentPage === "index.html" ||
            currentPage === ""
        ) {

            activePage = "home";

        }


        // ==========================================
        // APPLY ACTIVE CLASS
        // ==========================================

        document.querySelectorAll(
            ".sidebar-link[data-page]"
        ).forEach(link => {

            const page = link.dataset.page;

            link.classList.toggle(
                "active",
                page === activePage
            );

            // Prevent placeholder links from navigating
            if (link.getAttribute("href") === "#") {

                link.addEventListener("click", event => {
                    event.preventDefault();
                });

            }

        });

    } catch (error) {

        console.error("AURIVA Sidebar Error:", error);

    }

}


/* ==========================================
   REMOVE SIDEBAR AFTER LOGOUT
========================================== */

function removeAurivaSidebar() {

    const mount = document.getElementById("sidebarMount");

    if (mount) {

        mount.innerHTML = "";
        mount.hidden = true;

    }

    // Stop unread badge polling
    if (aurivaMessageBadgeTimer) {

        clearInterval(aurivaMessageBadgeTimer);

        aurivaMessageBadgeTimer = null;

    }

    document.body.classList.remove("has-auriva-sidebar");

}


window.initAurivaSidebar = initAurivaSidebar;
window.removeAurivaSidebar = removeAurivaSidebar;


/* ==========================================
   AUTOMATICALLY LOAD SIDEBAR
========================================== */

document.addEventListener("DOMContentLoaded", () => {

    initAurivaSidebar();

});


/* ==========================================
   AURIVA — SEARCH FUNCTIONALITY
========================================== */

function initAurivaSearch() {

    const searchButton = document.querySelector(
        '.sidebar-link[data-page="search"]'
    );

    const searchPanel = document.getElementById(
        "aurivaSearchPanel"
    );

    const closeButton = document.getElementById(
        "closeSearchPanel"
    );

    const searchInput = document.getElementById(
        "userSearchInput"
    );

    const resultsContainer = document.getElementById(
        "userSearchResults"
    );

    if (
        !searchButton ||
        !searchPanel ||
        !searchInput ||
        !resultsContainer
    ) {

        console.error("AURIVA Search elements not found!");
        return;

    }

    const API_BASE_URL = "http://localhost:5000/api";
    const SERVER_URL = "http://localhost:5000";

    let searchTimer;


    /* ==========================================
       OPEN SEARCH PANEL
    ========================================== */

    searchButton.addEventListener("click", event => {

        event.preventDefault();

        searchPanel.classList.add("open");

        setTimeout(() => {
            searchInput.focus();
        }, 200);

    });


    /* ==========================================
       CLOSE SEARCH PANEL
    ========================================== */

    if (closeButton) {

        closeButton.addEventListener("click", () => {

            searchPanel.classList.remove("open");

        });

    }


    /* ==========================================
       ESCAPE HTML
    ========================================== */

    function escapeHTML(value) {

        return String(value || "").replace(/[&<>"']/g, char => ({

            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"

        })[char]);

    }


    /* ==========================================
       SEARCH USERS
    ========================================== */

    async function searchUsers(keyword) {

        const token = localStorage.getItem("aurivaToken");

        if (!token) {

            resultsContainer.innerHTML =
                '<p class="search-empty">Please login first.</p>';

            return;

        }

        if (keyword.length < 2) {

            resultsContainer.innerHTML =
                '<p class="search-empty">Type at least 2 characters.</p>';

            return;

        }

        resultsContainer.innerHTML =
            '<p class="search-empty">Searching...</p>';

        try {

            const response = await fetch(
                `${API_BASE_URL}/users/search?q=${encodeURIComponent(keyword)}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Search failed.");
            }

            if (!data.users || data.users.length === 0) {

                resultsContainer.innerHTML =
                    '<p class="search-empty">No users found.</p>';

                return;

            }


            /* ==========================================
               RENDER SEARCH RESULTS
            ========================================== */

            resultsContainer.innerHTML = data.users.map(user => {

                const avatar = user.profilePicture
                    ? (
                        user.profilePicture.startsWith("http")
                            ? user.profilePicture
                            : `${SERVER_URL}${user.profilePicture}`
                    )
                    : "";

                const avatarHTML = avatar

                    ? `<img src="${escapeHTML(avatar)}" alt="Profile">`

                    : `
                        <div class="search-avatar-placeholder">
                            ${escapeHTML(
                                (user.name || "U").charAt(0).toUpperCase()
                            )}
                        </div>
                    `;

                const isFollowing = Boolean(user.isFollowing);

                return `

                    <div class="search-user-card">

                        <a
                            href="public-profile.html?id=${encodeURIComponent(user._id)}"
                            class="search-user-profile"
                            title="View ${escapeHTML(user.username)}'s profile">

                            <div class="search-user-avatar">
                                ${avatarHTML}
                            </div>

                            <div class="search-user-info">

                                <strong>
                                    ${escapeHTML(user.username)}
                                </strong>

                                <span>
                                    ${escapeHTML(user.name)}
                                </span>

                            </div>

                        </a>

                        <button
                            class="search-follow-btn ${isFollowing ? "following" : ""}"
                            data-user-id="${escapeHTML(user._id)}"
                            type="button">

                            ${isFollowing ? "Following" : "Follow"}

                        </button>

                    </div>

                `;

            }).join("");

        } catch (error) {

            console.error("AURIVA Search Error:", error);

            resultsContainer.innerHTML =
                `<p class="search-empty">${escapeHTML(error.message)}</p>`;

        }

    }


    /* ==========================================
       SEARCH INPUT
    ========================================== */

    searchInput.addEventListener("input", function () {

        clearTimeout(searchTimer);

        const keyword = searchInput.value.trim();

        if (keyword.length < 2) {

            resultsContainer.innerHTML =
                '<p class="search-empty">Type at least 2 characters.</p>';

            return;

        }

        searchTimer = setTimeout(() => {

            searchUsers(keyword);

        }, 400);

    });


    /* ==========================================
       FOLLOW / UNFOLLOW
    ========================================== */

    resultsContainer.addEventListener("click", async event => {

        const button = event.target.closest(".search-follow-btn");

        if (!button) return;

        const userId = button.dataset.userId;

        const token = localStorage.getItem("aurivaToken");

        if (!token) return;

        button.disabled = true;

        try {

            const response = await fetch(
                `${API_BASE_URL}/users/${userId}/follow`,
                {
                    method: "PUT",

                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Follow action failed.");
            }

            button.textContent = data.isFollowing
                ? "Following"
                : "Follow";

            button.classList.toggle(
                "following",
                data.isFollowing
            );

        } catch (error) {

            console.error("Follow Error:", error);

            alert(error.message);

        } finally {

            button.disabled = false;

        }

    });

}


/* ==========================================
   AURIVA — MESSAGES UNREAD BADGE
========================================== */

async function refreshAurivaMessageBadge() {

    const badge = document.getElementById(
        "messagesUnreadBadge"
    );

    if (!badge) return;

    const token = localStorage.getItem("aurivaToken");

    if (!token) {

        badge.hidden = true;
        badge.style.display = "none";

        return;

    }

    try {

        const response = await fetch(
            "http://localhost:5000/api/messages/conversations",
            {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        if (!response.ok) {
            throw new Error("Unable to load unread messages.");
        }

        const data = await response.json();

        const conversations = Array.isArray(data.conversations)
            ? data.conversations
            : [];

        const totalUnread = conversations.reduce(
            (total, conversation) => {

                return total + Math.max(
                    0,
                    Number(conversation.unreadCount) || 0
                );

            },
            0
        );

        if (totalUnread > 0) {

            badge.textContent = totalUnread > 99
                ? "99+"
                : String(totalUnread);

            badge.hidden = false;
            badge.style.display = "inline-flex";

        } else {

            badge.textContent = "0";
            badge.hidden = true;
            badge.style.display = "none";

        }

    } catch (error) {

        console.error(
            "Messages badge error:",
            error
        );

    }

}


// Make function available globally
window.refreshAurivaMessageBadge = refreshAurivaMessageBadge;
