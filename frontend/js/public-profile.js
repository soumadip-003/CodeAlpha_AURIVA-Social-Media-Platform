
/* ==========================================
   AURIVA — PUBLIC PROFILE
   POSTS + REELS + DETAILS MODALS
========================================== */

(() => {
    "use strict";

    const API_BASE_URL = "http://localhost:5000/api";
    const SERVER_URL = "http://localhost:5000";

    const token = localStorage.getItem("aurivaToken");

    let savedUser = {};

    try {
        savedUser = JSON.parse(
            localStorage.getItem("aurivaUser") || "{}"
        );
    } catch (error) {
        console.error("Invalid saved user data:", error);
    }

    const params = new URLSearchParams(window.location.search);
    const profileUserId = params.get("id");

    let currentProfile = null;
    let publicPosts = [];
    let publicReels = [];

    let activePublicPostId = null;
    let activePublicReelId = null;
    let activePublicTab = "posts";

    const publicProfileMessage =
        document.getElementById("publicProfileMessage");

    const postsContainer =
        document.getElementById("publicPostsContainer");

    const followButton =
        document.getElementById("publicFollowButton");

    const publicPostModal =
        document.getElementById("publicPostModal");

    const publicPostModalBody =
        document.getElementById("publicPostModalBody");

    const closePublicPostModal =
        document.getElementById("closePublicPostModal");

    const publicPostModalOverlay =
        document.getElementById("publicPostModalOverlay");

    const followModal =
        document.getElementById("publicFollowModal");

    const followModalTitle =
        document.getElementById("publicFollowModalTitle");

    const followList =
        document.getElementById("publicFollowList");
const publicPostsTab =
    document.getElementById("publicPostsTab");

const publicReelsTab =
    document.getElementById("publicReelsTab");
    let publicReelsContainer = null;
    let publicReelsSection = null;
    let publicTabsContainer = null;

    let publicReelModal = null;
    let publicReelModalBody = null;
    let publicReelModalOverlay = null;
    let closePublicReelModalButton = null;

    /* ==========================================
       AUTHENTICATION
    ========================================== */

    if (!token) {
    window.location.href = "index.html";
} else if (!profileUserId) {
    showMessage("Profile ID not found.");
} else {
    initializePublicProfile();
}

    /* ==========================================
       HELPERS
    ========================================== */

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function getCurrentUserId() {
        return String(savedUser.id || savedUser._id || "");
    }

    function getUserId(user) {
        if (!user) return "";

        return String(
            typeof user === "object"
                ? user._id || user.id || ""
                : user
        );
    }

    function getUserName(user) {
        return user?.username || user?.name || "User";
    }

    function getImageURL(path) {
        if (!path) return "";

        if (
            path.startsWith("http://") ||
            path.startsWith("https://")
        ) {
            return path;
        }

        return `${SERVER_URL}${path.startsWith("/") ? "" : "/"}${path}`;
    }

    function formatDate(date) {
        if (!date) return "";

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) return "";

        return parsedDate.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    function getAvatarHTML(
        user,
        className = "post-comment-avatar"
    ) {
        const name = user?.name || user?.username || "User";
        const picture = user?.profilePicture;

        if (picture) {
            return `
                <img
                    src="${escapeHTML(getImageURL(picture))}"
                    class="${escapeHTML(className)}"
                    alt="${escapeHTML(name)}"
                    onerror="this.style.display='none'"
                >
            `;
        }

        return `
            <div class="${escapeHTML(className)} avatar-placeholder">
                ${escapeHTML(name.charAt(0).toUpperCase())}
            </div>
        `;
    }

    function showMessage(message) {
        if (publicProfileMessage) {
            publicProfileMessage.textContent = message;
        }
    }

    async function apiRequest(url, options = {}) {
        const response = await fetch(`${API_BASE_URL}${url}`, {
            ...options,
            headers: {
                Authorization: `Bearer ${token}`,
                ...(options.headers || {})
            }
        });

        let data = {};

        try {
            data = await response.json();
        } catch (error) {
            data = {};
        }

        if (!response.ok) {
            throw new Error(
                data.message || "Something went wrong."
            );
        }

        return data;
    }

    function findPublicPost(postId) {
        return publicPosts.find(
            post => String(post._id) === String(postId)
        );
    }

    function findPublicReel(reelId) {
        return publicReels.find(
            reel => String(reel._id) === String(reelId)
        );
    }

    function isPostLikedByMe(post) {
        const likes = Array.isArray(post?.likes)
            ? post.likes
            : [];

        return likes.some(like => {
            return getUserId(like) === getCurrentUserId();
        });
    }

    function isOwnProfile() {
        if (!currentProfile) return false;

        return getCurrentUserId() === String(
            currentProfile.id || currentProfile._id
        );
    }

    function isMyPost(post) {
        return getUserId(post?.user) === getCurrentUserId();
    }

    /* ==========================================
       PUBLIC PROFILE TABS
    ========================================== */

    function setupPublicProfileTabs() {
        if (!postsContainer) return;

        const postsSection =
            postsContainer.closest(".public-posts-section") ||
            postsContainer.parentElement;

        if (!postsSection) return;

        const existingHeading =
            postsSection.querySelector(".public-posts-heading");

        if (existingHeading) {
            existingHeading.style.display = "none";
        }

        const style = document.createElement("style");

        style.textContent = `
            .public-profile-tabs {
                display: flex;
                justify-content: center;
                align-items: center;
                gap: 45px;
                width: 100%;
                margin: 28px auto 25px;
                border-bottom: 1px solid rgba(128,128,128,.22);
            }

            .public-profile-tab {
                border: none;
                background: transparent;
                color: #888;
                padding: 14px 8px;
                font-size: 15px;
                font-weight: 600;
                cursor: pointer;
                border-bottom: 2px solid transparent;
                transition: .2s ease;
            }

            .public-profile-tab.active {
                color: var(--text-color, #222);
                border-bottom-color: var(--primary-color, #6c63ff);
            }

            .public-reels-section {
                width: 100%;
                display: none;
            }

            .public-reels-section.active {
                display: block;
            }

            .public-posts-section.public-tab-hidden {
                display: none !important;
            }

            .public-reels-grid {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 18px;
                width: 100%;
            }

            .public-reel-card {
                position: relative;
                width: 100%;
                aspect-ratio: 3 / 4;
                overflow: hidden;
                border-radius: 12px;
                background: #111;
                cursor: pointer;
            }

            .public-reel-card video {
                width: 100%;
                height: 100%;
                display: block;
                object-fit: cover;
                background: #111;
            }

            .public-reel-card-overlay {
                position: absolute;
                inset: auto 0 0;
                padding: 35px 12px 12px;
                color: #fff;
                background: linear-gradient(
                    transparent,
                    rgba(0,0,0,.78)
                );
                pointer-events: none;
            }

            .public-reel-card-caption {
                font-size: 13px;
                line-height: 1.4;
                margin-bottom: 8px;
                overflow: hidden;
                display: -webkit-box;
                -webkit-line-clamp: 2;
                -webkit-box-orient: vertical;
            }

            .public-reel-card-stats {
                display: flex;
                gap: 14px;
                font-size: 12px;
            }

            .public-reel-empty {
                grid-column: 1 / -1;
                text-align: center;
                padding: 45px 15px;
                color: #888;
            }

            .public-reel-modal {
                position: fixed;
                inset: 0;
                z-index: 99999;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 20px;
            }

            .public-reel-modal.show {
                display: flex;
            }

            .public-reel-modal-overlay {
                position: absolute;
                inset: 0;
                background: rgba(0,0,0,.82);
            }

            .public-reel-modal-content {
                position: relative;
                z-index: 1;
                display: grid;
                grid-template-columns: minmax(0, 1.1fr) minmax(320px, .9fr);
                width: min(1050px, 96vw);
                height: min(760px, 90vh);
                overflow: hidden;
                border-radius: 14px;
                background: var(--card-bg, #fff);
                color: var(--text-color, #222);
            }

            .public-reel-video-area {
                min-width: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                background: #080808;
            }

            .public-reel-video-area video {
                width: 100%;
                height: 100%;
                max-height: 100%;
                object-fit: contain;
                background: #080808;
            }

            .public-reel-info {
                min-width: 0;
                display: flex;
                flex-direction: column;
                overflow: hidden;
            }

            .public-reel-modal-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 17px;
                border-bottom: 1px solid rgba(128,128,128,.2);
            }

            .public-reel-creator {
                display: flex;
                align-items: center;
                gap: 10px;
                min-width: 0;
            }

            .public-reel-creator strong {
                display: block;
                overflow-wrap: anywhere;
            }

            .public-reel-creator small {
                color: #888;
            }

            .public-reel-close {
                border: 0;
                background: transparent;
                color: inherit;
                font-size: 26px;
                cursor: pointer;
            }

            .public-reel-details-scroll {
                padding: 17px;
                overflow-y: auto;
                flex: 1;
            }

            .public-reel-caption {
                line-height: 1.6;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }

            .public-reel-stats {
                display: flex;
                gap: 18px;
                flex-wrap: wrap;
                padding: 15px 0;
                margin: 12px 0;
                border-top: 1px solid rgba(128,128,128,.2);
                border-bottom: 1px solid rgba(128,128,128,.2);
                font-size: 13px;
            }

            .public-reel-details-scroll h4 {
                margin: 18px 0 12px;
            }

            .public-reel-liked-user {
                display: flex;
                align-items: center;
                gap: 9px;
                margin: 9px 0;
            }

            .public-reel-liked-user img,
            .public-reel-liked-user .avatar-placeholder {
                width: 32px;
                // height: 32px;
                border-radius: 50%;
                object-fit: cover;
            }

            .public-reel-comment {
                display: flex;
                gap: 9px;
                margin: 15px 0;
            }

            .public-reel-comment-content {
                min-width: 0;
                flex: 1;
            }

            .public-reel-comment-content p {
                margin: 4px 0;
                overflow-wrap: anywhere;
            }

            .public-reel-comment-content small {
                color: #888;
                font-size: 11px;
            }

            .public-reel-reply {
                margin: 9px 0 9px 42px;
                padding-left: 10px;
                border-left: 2px solid rgba(128,128,128,.3);
                font-size: 13px;
            }

            .public-reel-comment-form,
            .public-reel-reply-form {
                display: flex;
                gap: 8px;
                margin-top: 12px;
            }

            .public-reel-comment-form input,
            .public-reel-reply-form input {
                min-width: 0;
                flex: 1;
                padding: 10px;
                border: 1px solid rgba(128,128,128,.35);
                border-radius: 8px;
                background: transparent;
                color: inherit;
            }

            .public-reel-comment-form button,
            .public-reel-reply-form button {
                padding: 9px 13px;
                border: 0;
                border-radius: 8px;
                background: var(--primary-color, #6c63ff);
                color: white;
                cursor: pointer;
            }

            .public-reel-reply-toggle {
                border: 0;
                background: transparent;
                color: var(--primary-color, #6c63ff);
                cursor: pointer;
                padding: 4px 0;
                font-size: 12px;
            }

            @media (max-width: 700px) {
                .public-profile-tabs {
                    gap: 28px;
                }

                .public-reels-grid {
                    gap: 8px;
                }

                .public-reel-card {
                    border-radius: 7px;
                }

                .public-reel-modal {
                    padding: 8px;
                }

                .public-reel-modal-content {
                    display: flex;
                    flex-direction: column;
                    width: 100%;
                    height: 94vh;
                    overflow-y: auto;
                }

                .public-reel-video-area {
                    flex: 0 0 42%;
                    min-height: 220px;
                }

                .public-reel-video-area video {
                    max-height: 100%;
                }

                .public-reel-info {
                    flex: 1;
                    min-height: 0;
                }
            }
        `;

        document.head.appendChild(style);

        publicTabsContainer = document.createElement("div");
        publicTabsContainer.className = "public-profile-tabs";

        publicTabsContainer.innerHTML = `
            <button
                type="button"
                class="public-profile-tab active"
                data-tab="posts"
            >
                Posts
            </button>

            <button
                type="button"
                class="public-profile-tab"
                data-tab="reels"
            >
                Reels
            </button>
        `;

        postsSection.parentNode.insertBefore(
            publicTabsContainer,
            postsSection
        );

        publicReelsSection = document.createElement("section");
        publicReelsSection.className = "public-reels-section";

        publicReelsSection.innerHTML = `
            <div id="publicReelsContainer" class="public-reels-grid">
                <p class="public-reel-empty">Loading reels...</p>
            </div>
        `;

        postsSection.parentNode.insertBefore(
            publicReelsSection,
            postsSection.nextSibling
        );

        publicReelsContainer =
            publicReelsSection.querySelector(
                "#publicReelsContainer"
            );

        publicTabsContainer.addEventListener("click", event => {
            const tab = event.target.closest("[data-tab]");

            if (!tab) return;

            switchPublicTab(tab.dataset.tab);
        });
    }

    function switchPublicTab(tabName) {
        if (!["posts", "reels"].includes(tabName)) return;

        activePublicTab = tabName;

        publicTabsContainer
            ?.querySelectorAll(".public-profile-tab")
            .forEach(tab => {
                tab.classList.toggle(
                    "active",
                    tab.dataset.tab === tabName
                );
            });

        const postsSection =
            postsContainer?.closest(".public-posts-section") ||
            postsContainer?.parentElement;

        postsSection?.classList.toggle(
            "public-tab-hidden",
            tabName !== "posts"
        );

        publicReelsSection?.classList.toggle(
            "active",
            tabName === "reels"
        );
    }

    /* ==========================================
       INITIALIZE PROFILE
    ========================================== */

    async function initializePublicProfile() {
        try {
            showMessage("Loading profile...");

            await Promise.all([
    loadPublicProfile(),
    loadUserPosts()
]);

            showMessage("");

        } catch (error) {
            console.error("Public Profile Error:", error);
            showMessage(error.message);
        }
    }

    /* ==========================================
       LOAD PUBLIC PROFILE
    ========================================== */

    async function loadPublicProfile() {
        const data = await apiRequest(
            `/users/${encodeURIComponent(profileUserId)}`
        );

        currentProfile = data.user;

        if (!currentProfile) {
            throw new Error("User profile not found.");
        }

        const publicName = document.getElementById("publicName");
        const publicUsername = document.getElementById("publicUsername");
        const publicBio = document.getElementById("publicBio");

        const publicPostsCount =
            document.getElementById("publicPostsCount");

        const publicFollowersCount =
            document.getElementById("publicFollowersCount");

        const publicFollowingCount =
            document.getElementById("publicFollowingCount");

        if (publicName) {
            publicName.textContent =
                currentProfile.name || "AURIVA User";
        }

        if (publicUsername) {
            publicUsername.textContent =
                `@${currentProfile.username || "user"}`;
        }

        if (publicBio) {
            publicBio.textContent =
                currentProfile.bio || "No bio available.";
        }

        if (publicPostsCount) {
            publicPostsCount.textContent =
                currentProfile.postsCount ?? 0;
        }

        if (publicFollowersCount) {
            publicFollowersCount.textContent =
                currentProfile.followers ?? 0;
        }

        if (publicFollowingCount) {
            publicFollowingCount.textContent =
                currentProfile.following ?? 0;
        }

        /* PROFILE PICTURE */

        const profilePicture =
            document.getElementById("publicProfilePicture");

        const avatarPlaceholder =
            document.getElementById("publicAvatarPlaceholder");

        if (profilePicture && avatarPlaceholder) {
            if (currentProfile.profilePicture) {
                profilePicture.src = getImageURL(
                    currentProfile.profilePicture
                );

                profilePicture.style.display = "block";
                avatarPlaceholder.style.display = "none";
            } else {
                profilePicture.style.display = "none";
                avatarPlaceholder.style.display = "flex";

                avatarPlaceholder.textContent =
                    (currentProfile.name || "U")
                        .charAt(0)
                        .toUpperCase();
            }

            profilePicture.onerror = () => {
                profilePicture.style.display = "none";
                avatarPlaceholder.style.display = "flex";

                avatarPlaceholder.textContent =
                    (currentProfile.name || "U")
                        .charAt(0)
                        .toUpperCase();
            };
        }

        /* COVER PICTURE */

        const coverPicture =
            document.getElementById("publicCoverPicture");

        if (coverPicture) {
            if (currentProfile.coverPicture) {
                coverPicture.src = getImageURL(
                    currentProfile.coverPicture
                );

                coverPicture.style.display = "block";
            } else {
                coverPicture.style.display = "none";
            }
        }

        /* OWN PROFILE CHECK */

        if (followButton) {
            if (isOwnProfile()) {
                followButton.style.display = "none";
            } else {
                followButton.style.display = "inline-flex";

                updateFollowButton(
    Boolean(currentProfile.isFollowing),
    Boolean(currentProfile.isRequested)
);
            }
        }

        document.title =
            `${currentProfile.name || "User"} | AURIVA`;
    }
/* ==========================================
   PUBLIC PROFILE TAB NAVIGATION
========================================== */

publicReelsTab?.addEventListener("click", () => {
    window.location.href =
        `public-reels.html?id=${encodeURIComponent(profileUserId)}`;
});
    /* ==========================================
       FOLLOW / UNFOLLOW
    ========================================== */

    function updateFollowButton(isFollowing, isRequested = false) {
    if (!followButton) return;

    followButton.classList.remove("following", "requested");

    if (isFollowing) {
        followButton.textContent = "Following";
        followButton.classList.add("following");
    } 
    else if (isRequested) {
        followButton.textContent = "Requested";
        followButton.classList.add("requested");
    } 
    else {
        followButton.textContent = "Follow";
    }
}
    followButton?.addEventListener("click", async () => {
    if (!currentProfile) return;

    // Already following or request pending
    if (
        currentProfile.isFollowing ||
        currentProfile.isRequested
    ) {
        return;
    }

    followButton.disabled = true;

    try {
        const data = await apiRequest(
            `/users/${encodeURIComponent(profileUserId)}/follow`,
            { method: "PUT" }
        );

        currentProfile.isFollowing = Boolean(data.isFollowing);

        currentProfile.isRequested = Boolean(data.isRequested);

        updateFollowButton(
            currentProfile.isFollowing,
            currentProfile.isRequested
        );

        const followersCount =
            document.getElementById("publicFollowersCount");

        if (followersCount && data.followersCount !== undefined) {
            followersCount.textContent = data.followersCount;
        }

    } catch (error) {
        alert(error.message);

    } finally {
        followButton.disabled = false;
    }
});
    /* ==========================================
       RENDER REPLIES
    ========================================== */

    function renderReplies(replies) {
        if (!Array.isArray(replies) || !replies.length) {
            return "";
        }

        return `
            <div class="post-replies-list">
                ${replies.map(reply => `
                    <div class="post-reply-item">

                        ${getAvatarHTML(
                            reply.user,
                            "post-reply-avatar"
                        )}

                        <div class="post-reply-content">

                            <strong>
                                @${escapeHTML(
                                    getUserName(reply.user)
                                )}
                            </strong>

                            <p>${escapeHTML(reply.text)}</p>

                            <small>
                                ${escapeHTML(
                                    formatDate(reply.createdAt)
                                )}
                            </small>

                        </div>

                    </div>
                `).join("")}
            </div>
        `;
    }

    /* ==========================================
       RENDER MODAL COMMENTS
    ========================================== */

    function renderComments(comments, postId) {
        if (!Array.isArray(comments) || !comments.length) {
            return `
                <p class="post-no-comments">
                    No comments yet. Be the first!
                </p>
            `;
        }

        return comments.map(comment => {
            const commentId = escapeHTML(comment._id);

            const replies = Array.isArray(comment.replies)
                ? comment.replies
                : [];

            return `
                <div class="post-detail-comment">

                    <div class="post-comment-main">

                        ${getAvatarHTML(comment.user)}

                        <div class="post-comment-content">

                            <strong>
                                @${escapeHTML(
                                    getUserName(comment.user)
                                )}
                            </strong>

                            <p>${escapeHTML(comment.text)}</p>

                            <small>
                                ${escapeHTML(
                                    formatDate(comment.createdAt)
                                )}
                            </small>

                            <button
                                type="button"
                                class="post-reply-toggle"
                                data-comment-id="${commentId}"
                            >
                                Reply
                            </button>

                        </div>

                    </div>

                    ${renderReplies(replies)}

                    <form
                        class="post-reply-form"
                        data-post-id="${escapeHTML(postId)}"
                        data-comment-id="${commentId}"
                        hidden
                    >

                        <input
                            type="text"
                            name="reply"
                            maxlength="500"
                            placeholder="Write a reply..."
                            required
                        >

                        <button type="submit">Reply</button>

                    </form>

                </div>
            `;
        }).join("");
    }

    /* ==========================================
       RENDER GRID COMMENTS
    ========================================== */

    function renderGridComments(comments, postId) {
        if (!Array.isArray(comments) || !comments.length) {
            return `
                <p class="public-no-comments">
                    No comments yet.
                </p>
            `;
        }

        return comments.map(comment => `
            <div class="public-comment-block">

                <div class="public-comment">

                    <strong>
                        @${escapeHTML(
                            getUserName(comment.user)
                        )}
                    </strong>

                    <span>
                        ${escapeHTML(comment.text)}
                    </span>

                </div>

                ${
                    Array.isArray(comment.replies) &&
                    comment.replies.length
                        ? `
                            <div class="public-replies-list">

                                ${comment.replies.map(reply => `
                                    <div class="public-reply">

                                        <strong>
                                            @${escapeHTML(
                                                getUserName(reply.user)
                                            )}
                                        </strong>

                                        <span>
                                            ${escapeHTML(reply.text)}
                                        </span>

                                    </div>
                                `).join("")}

                            </div>
                        `
                        : ""
                }

                <form
                    class="public-reply-form"
                    data-post-id="${escapeHTML(postId)}"
                    data-comment-id="${escapeHTML(comment._id)}"
                >

                    <input
                        type="text"
                        name="reply"
                        maxlength="500"
                        placeholder="Write a reply..."
                        required
                    >

                    <button type="submit">Reply</button>

                </form>

            </div>
        `).join("");
    }

    /* ==========================================
       LOAD USER POSTS
    ========================================== */

    async function loadUserPosts() {
        if (!postsContainer) {
            throw new Error(
                "Public posts container not found in HTML."
            );
        }

        const data = await apiRequest(
            `/posts/user/${encodeURIComponent(profileUserId)}`
        );

        publicPosts = Array.isArray(data.posts)
            ? data.posts
            : [];

        const publicPostsCount =
            document.getElementById("publicPostsCount");

        if (publicPostsCount) {
            publicPostsCount.textContent =
                data.totalPosts ?? publicPosts.length;
        }

        if (!publicPosts.length) {
            postsContainer.innerHTML = `
                <p class="public-empty">
                    This user has not shared any posts yet.
                </p>
            `;

            return;
        }

        postsContainer.innerHTML = publicPosts.map(post => {
            const postId = escapeHTML(post._id);

            const imageHTML = post.image
                ? `
                    <img
                        src="${escapeHTML(
                            getImageURL(post.image)
                        )}"
                        class="public-post-image"
                        alt="Post image"
                        loading="lazy"
                    >
                `
                : "";

            const captionHTML = post.caption
                ? `
                    <p class="public-post-caption">
                        ${escapeHTML(post.caption)}
                    </p>
                `
                : "";

            const likes = Array.isArray(post.likes)
                ? post.likes
                : [];

            const isLiked = isPostLikedByMe(post);

            const comments = Array.isArray(post.comments)
                ? post.comments
                : [];

            return `
                <article
                    class="public-post-item"
                    data-post-id="${postId}"
                >

                    ${imageHTML}

                    <div class="public-post-content">

                        ${captionHTML}

                        <div class="public-post-actions">

                            <button
                                type="button"
                                class="public-like-btn ${
                                    isLiked ? "liked" : ""
                                }"
                                data-post-id="${postId}"
                            >
                                ${isLiked ? "♥" : "♡"}

                                <span class="like-count">
                                    ${likes.length}
                                </span>
                            </button>

                            <button
                                type="button"
                                class="public-comment-toggle"
                                data-post-id="${postId}"
                            >
                                💬

                                <span class="comment-count">
                                    ${comments.length}
                                </span>
                            </button>

                            <button
                                type="button"
                                class="public-share-btn"
                                data-post-id="${postId}"
                            >
                                ↗ Share
                            </button>

                        </div>

                        <div
                            class="public-comments-section"
                            id="comments-${postId}"
                        >

                            <div class="public-comments-list">
                                ${renderGridComments(
                                    comments,
                                    postId
                                )}
                            </div>

                            <form
                                class="public-comment-form"
                                data-post-id="${postId}"
                            >

                                <input
                                    type="text"
                                    name="comment"
                                    maxlength="500"
                                    placeholder="Write a comment..."
                                    required
                                >

                                <button type="submit">Post</button>

                            </form>

                        </div>

                    </div>

                </article>
            `;
        }).join("");
    }

    /* ==========================================
       PUBLIC POST MODAL
    ========================================== */

    function openPublicPostModal(postId) {
        const post = findPublicPost(postId);

        if (
            !post ||
            !publicPostModal ||
            !publicPostModalBody
        ) {
            return;
        }

        activePublicPostId = String(postId);

        const likes = Array.isArray(post.likes)
            ? post.likes
            : [];

        const comments = Array.isArray(post.comments)
            ? post.comments
            : [];

        const isLiked = isPostLikedByMe(post);
        const showDeleteButton = isMyPost(post);
        const hasImage = Boolean(post.image);

        const imageHTML = hasImage
            ? `
                <img
                    src="${escapeHTML(
                        getImageURL(post.image)
                    )}"
                    class="post-detail-image"
                    alt="Post image"
                    loading="eager"
                >
            `
            : "";

        publicPostModalBody.innerHTML = `
            <div class="post-detail-content ${
                hasImage
                    ? "has-post-image"
                    : "no-post-image"
            }">

                ${imageHTML}

                <div class="post-detail-info">

                    <div class="post-detail-caption">
                        <p>${escapeHTML(post.caption || "")}</p>
                    </div>

                    <div class="post-detail-meta">

                        <button
                            type="button"
                            id="modalLikeButton"
                            class="post-detail-action-btn post-detail-like-btn ${
                                isLiked ? "liked" : ""
                            }"
                            data-post-id="${escapeHTML(postId)}"
                        >
                            <span class="action-icon">
                                ${isLiked ? "♥" : "♡"}
                            </span>

                            <span id="modalLikeCount">
                                ${likes.length}
                            </span>

                            <span>Likes</span>
                        </button>

                        <button
                            type="button"
                            class="post-detail-action-btn post-detail-comment-btn"
                            id="modalCommentsScrollButton"
                        >
                            <span class="action-icon">💬</span>

                            <span id="modalCommentCount">
                                ${comments.length}
                            </span>

                            <span>Comments</span>
                        </button>

                        <button
                            type="button"
                            id="modalShareButton"
                            class="post-detail-action-btn post-detail-share-btn"
                            data-post-id="${escapeHTML(postId)}"
                        >
                            <span class="action-icon">↗</span>
                            <span>Share</span>
                        </button>

                    </div>

                    <p class="post-detail-date">
                        ${escapeHTML(formatDate(post.createdAt))}
                    </p>

                    <div class="post-detail-likes">

                        <h4>Liked By</h4>

                        <div id="postLikesList">
                            <p>Loading likes...</p>
                        </div>

                    </div>

                    <div
                        class="post-detail-comments"
                        id="modalCommentsSection"
                    >

                        <h4>Comments</h4>

                        <div id="modalCommentsList">
                            ${renderComments(comments, postId)}
                        </div>

                        <form
                            class="post-comment-form"
                            id="modalCommentForm"
                            data-post-id="${escapeHTML(postId)}"
                        >

                            <input
                                type="text"
                                name="comment"
                                maxlength="500"
                                placeholder="Write a comment..."
                                required
                            >

                            <button type="submit">Post</button>

                        </form>

                    </div>

                    ${
                        showDeleteButton
                            ? `
                                <button
                                    type="button"
                                    class="delete-post-btn"
                                    id="deletePublicPostButton"
                                    data-post-id="${escapeHTML(postId)}"
                                >
                                    Delete This Post
                                </button>
                            `
                            : ""
                    }

                </div>

            </div>
        `;

        publicPostModal.hidden = false;
        publicPostModal.classList.add("show");

        document.body.style.overflow = "hidden";

        loadPostLikes(postId);
    }

    function closePublicPostDetailModal() {
        if (!publicPostModal) return;

        publicPostModal.classList.remove("show");
        publicPostModal.hidden = true;

        document.body.style.overflow = "";

        activePublicPostId = null;
    }

    closePublicPostModal?.addEventListener(
        "click",
        closePublicPostDetailModal
    );

    publicPostModalOverlay?.addEventListener(
        "click",
        closePublicPostDetailModal
    );

    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;

        if (publicPostModal && !publicPostModal.hidden) {
            closePublicPostDetailModal();
        }

        if (publicReelModal?.classList.contains("show")) {
            closePublicReelDetailModal();
        }
    });

    /* ==========================================
       LOAD POST LIKES
    ========================================== */

    async function loadPostLikes(postId) {
        const likesList =
            document.getElementById("postLikesList");

        if (!likesList) return;

        try {
            const data = await apiRequest(
                `/posts/${postId}/likes`
            );

            const users = Array.isArray(data.users)
                ? data.users
                : [];

            if (!users.length) {
                likesList.innerHTML = "<p>No likes yet.</p>";
                return;
            }

            likesList.innerHTML = users.map(user => `
                <div class="post-liked-user">

                    ${getAvatarHTML(
                        user,
                        "post-liked-avatar"
                    )}

                    <div class="post-liked-info">

                        <strong>
                            ${escapeHTML(user.name || "User")}
                        </strong>

                        <span>
                            @${escapeHTML(user.username || "user")}
                        </span>

                    </div>

                </div>
            `).join("");

        } catch (error) {
            console.error("Load Likes Error:", error);

            likesList.innerHTML =
                "<p>Unable to load likes.</p>";
        }
    }

    async function refreshPublicPostModal(postId) {
        await loadUserPosts();

        const updatedPost = findPublicPost(postId);

        if (updatedPost) {
            openPublicPostModal(postId);
        } else {
            closePublicPostDetailModal();
        }
    }

    /* ==========================================
       SHARE POST
    ========================================== */

    async function sharePublicPost(postId) {
        const shareURL =
            `${window.location.origin}${window.location.pathname}` +
            `?id=${encodeURIComponent(profileUserId)}` +
            `#post-${encodeURIComponent(postId)}`;

        try {
            if (navigator.share) {
                await navigator.share({
                    title: "AURIVA Post",
                    text: "Check out this post on AURIVA!",
                    url: shareURL
                });

            } else if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(shareURL);

                alert("Post link copied!");

            } else {
                prompt("Copy this post link:", shareURL);
            }

        } catch (error) {
            if (error.name !== "AbortError") {
                alert("Unable to share this post.");
            }
        }
    }

    /* ==========================================
       POST GRID CLICK EVENTS
    ========================================== */

    postsContainer?.addEventListener("click", async event => {

        const likeButton =
            event.target.closest(".public-like-btn");

        if (likeButton) {
            const postId = likeButton.dataset.postId;

            likeButton.disabled = true;

            try {
                const data = await apiRequest(
                    `/posts/${postId}/like`,
                    { method: "PUT" }
                );

                likeButton.classList.toggle(
                    "liked",
                    data.isLiked
                );

                likeButton.innerHTML = `
                    ${data.isLiked ? "♥" : "♡"}

                    <span class="like-count">
                        ${data.likesCount}
                    </span>
                `;

                const post = findPublicPost(postId);

                if (post) {
                    if (data.isLiked) {
                        if (!Array.isArray(post.likes)) {
                            post.likes = [];
                        }

                        if (!isPostLikedByMe(post)) {
                            post.likes.push(getCurrentUserId());
                        }

                    } else {
                        post.likes = (post.likes || []).filter(like => {
                            return getUserId(like) !== getCurrentUserId();
                        });
                    }
                }

            } catch (error) {
                alert(error.message);

            } finally {
                likeButton.disabled = false;
            }

            return;
        }

        const commentToggle =
            event.target.closest(".public-comment-toggle");

        if (commentToggle) {
            openPublicPostModal(commentToggle.dataset.postId);
            return;
        }

        const shareButton =
            event.target.closest(".public-share-btn");

        if (shareButton) {
            await sharePublicPost(shareButton.dataset.postId);
            return;
        }

        const postCard =
            event.target.closest(".public-post-item");

        if (postCard) {
            openPublicPostModal(postCard.dataset.postId);
        }
    });

    /* ==========================================
       POST MODAL CLICK EVENTS
    ========================================== */

    publicPostModalBody?.addEventListener("click", async event => {

        const commentsScrollButton =
            event.target.closest("#modalCommentsScrollButton");

        if (commentsScrollButton) {
            document.getElementById(
                "modalCommentsSection"
            )?.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

            return;
        }

        const likeButton =
            event.target.closest("#modalLikeButton");

        if (likeButton) {
            const postId = likeButton.dataset.postId;

            likeButton.disabled = true;

            try {
                const data = await apiRequest(
                    `/posts/${postId}/like`,
                    { method: "PUT" }
                );

                const post = findPublicPost(postId);

                if (post) {
                    if (data.isLiked) {
                        if (!Array.isArray(post.likes)) {
                            post.likes = [];
                        }

                        if (!isPostLikedByMe(post)) {
                            post.likes.push(getCurrentUserId());
                        }

                    } else {
                        post.likes = (post.likes || []).filter(like => {
                            return getUserId(like) !== getCurrentUserId();
                        });
                    }
                }

                likeButton.classList.toggle(
                    "liked",
                    data.isLiked
                );

                likeButton.innerHTML = `
                    <span class="action-icon">
                        ${data.isLiked ? "♥" : "♡"}
                    </span>

                    <span id="modalLikeCount">
                        ${data.likesCount}
                    </span>

                    <span>Likes</span>
                `;

                const gridLikeButton =
                    postsContainer?.querySelector(
                        `.public-like-btn[data-post-id="${postId}"]`
                    );

                if (gridLikeButton) {
                    gridLikeButton.classList.toggle(
                        "liked",
                        data.isLiked
                    );

                    gridLikeButton.innerHTML = `
                        ${data.isLiked ? "♥" : "♡"}

                        <span class="like-count">
                            ${data.likesCount}
                        </span>
                    `;
                }

                await loadPostLikes(postId);

            } catch (error) {
                alert(error.message);

            } finally {
                likeButton.disabled = false;
            }

            return;
        }

        const replyToggle =
            event.target.closest(".post-reply-toggle");

        if (replyToggle) {
            const commentBlock =
                replyToggle.closest(".post-detail-comment");

            const replyForm =
                commentBlock?.querySelector(".post-reply-form");

            if (replyForm) {
                replyForm.hidden = !replyForm.hidden;

                if (!replyForm.hidden) {
                    replyForm.querySelector("input")?.focus();
                }
            }

            return;
        }

        const shareButton =
            event.target.closest("#modalShareButton");

        if (shareButton) {
            await sharePublicPost(shareButton.dataset.postId);
            return;
        }

        const deleteButton =
            event.target.closest("#deletePublicPostButton");

        if (deleteButton) {
            const postId = deleteButton.dataset.postId;

            if (!confirm(
                "Are you sure you want to delete this post?"
            )) {
                return;
            }

            deleteButton.disabled = true;

            try {
                await apiRequest(
                    `/posts/${postId}`,
                    { method: "DELETE" }
                );

                closePublicPostDetailModal();

                await loadUserPosts();

                alert("Post deleted successfully!");

            } catch (error) {
                alert(error.message);
                deleteButton.disabled = false;
            }
        }
    });

    /* ==========================================
       POST GRID COMMENT / REPLY SUBMIT
    ========================================== */

    postsContainer?.addEventListener("submit", async event => {

        const commentForm =
            event.target.closest(".public-comment-form");

        if (commentForm) {
            event.preventDefault();

            const postId = commentForm.dataset.postId;

            const input = commentForm.querySelector(
                'input[name="comment"]'
            );

            const commentText = input?.value.trim();

            if (!commentText) return;

            const submitButton =
                commentForm.querySelector("button");

            submitButton.disabled = true;

            try {
                await apiRequest(
                    `/posts/${postId}/comments`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            text: commentText
                        })
                    }
                );

                await loadUserPosts();

                document.getElementById(
                    `comments-${postId}`
                )?.classList.add("open");

            } catch (error) {
                alert(error.message);

            } finally {
                submitButton.disabled = false;
            }

            return;
        }

        const replyForm =
            event.target.closest(".public-reply-form");

        if (replyForm) {
            event.preventDefault();

            const postId = replyForm.dataset.postId;
            const commentId = replyForm.dataset.commentId;

            const input = replyForm.querySelector(
                'input[name="reply"]'
            );

            const replyText = input?.value.trim();

            if (!replyText) return;

            const submitButton =
                replyForm.querySelector("button");

            submitButton.disabled = true;

            try {
                await apiRequest(
                    `/posts/${postId}/comments/${commentId}/replies`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            text: replyText
                        })
                    }
                );

                await loadUserPosts();

                document.getElementById(
                    `comments-${postId}`
                )?.classList.add("open");

            } catch (error) {
                alert(error.message);

            } finally {
                submitButton.disabled = false;
            }
        }
    });

    /* ==========================================
       POST MODAL COMMENT / REPLY SUBMIT
    ========================================== */

    publicPostModalBody?.addEventListener("submit", async event => {

        const commentForm =
            event.target.closest("#modalCommentForm");

        if (commentForm) {
            event.preventDefault();

            const postId = commentForm.dataset.postId;

            const input = commentForm.querySelector(
                'input[name="comment"]'
            );

            const commentText = input?.value.trim();

            if (!commentText) return;

            const submitButton =
                commentForm.querySelector("button");

            submitButton.disabled = true;

            try {
                await apiRequest(
                    `/posts/${postId}/comments`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            text: commentText
                        })
                    }
                );

                await refreshPublicPostModal(postId);

            } catch (error) {
                alert(error.message);

            } finally {
                submitButton.disabled = false;
            }

            return;
        }

        const replyForm =
            event.target.closest(".post-reply-form");

        if (replyForm) {
            event.preventDefault();

            const postId = replyForm.dataset.postId;
            const commentId = replyForm.dataset.commentId;

            const input = replyForm.querySelector(
                'input[name="reply"]'
            );

            const replyText = input?.value.trim();

            if (!replyText) return;

            const submitButton =
                replyForm.querySelector("button");

            submitButton.disabled = true;

            try {
                await apiRequest(
                    `/posts/${postId}/comments/${commentId}/replies`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            text: replyText
                        })
                    }
                );

                await refreshPublicPostModal(postId);

            } catch (error) {
                alert(error.message);

            } finally {
                submitButton.disabled = false;
            }
        }
    });

    /* ==========================================
       LOAD PUBLIC REELS
    ========================================== */

    async function loadPublicReels() {
        if (!publicReelsContainer) return;

        publicReelsContainer.innerHTML = `
            <p class="public-reel-empty">Loading reels...</p>
        `;

        const data = await apiRequest(
            `/reels/user/${encodeURIComponent(profileUserId)}`
        );

        publicReels = Array.isArray(data.reels)
            ? data.reels
            : [];

        renderPublicReels();
    }

    /* ==========================================
       RENDER PUBLIC REELS GRID
    ========================================== */

    function renderPublicReels() {
        if (!publicReelsContainer) return;

        if (!publicReels.length) {
            publicReelsContainer.innerHTML = `
                <p class="public-reel-empty">
                    This user has not shared any reels yet.
                </p>
            `;

            return;
        }

        publicReelsContainer.innerHTML = publicReels.map(reel => {
            const reelId = escapeHTML(reel._id);

            const videoPath =
                reel.video || reel.videoUrl || reel.url || "";

            const caption = reel.caption || "";

            const likes = Array.isArray(reel.likes)
                ? reel.likes.length
                : Number(reel.likesCount || 0);

            const comments = Array.isArray(reel.comments)
                ? reel.comments.length
                : Number(reel.commentsCount || 0);

            return `
                <article
                    class="public-reel-card"
                    data-reel-id="${reelId}"
                    title="View Reel"
                >

                    <video
                        src="${escapeHTML(getImageURL(videoPath))}"
                        muted
                        playsinline
                        preload="metadata"
                    ></video>

                    <div class="public-reel-card-overlay">

                        <p class="public-reel-card-caption">
                            ${escapeHTML(caption)}
                        </p>

                        <div class="public-reel-card-stats">
                            <span>▶ ${Number(reel.views || 0)}</span>
                            <span>♥ ${likes}</span>
                            <span>💬 ${comments}</span>
                        </div>

                    </div>

                </article>
            `;
        }).join("");
    }

    /* ==========================================
       REEL VIDEO PREVIEW
    ========================================== */

    publicReelsContainer?.addEventListener("mouseover", event => {
        const card = event.target.closest(".public-reel-card");

        if (!card) return;

        const video = card.querySelector("video");

        if (video) {
            video.play().catch(() => {});
        }
    });

    publicReelsContainer?.addEventListener("mouseout", event => {
        const card = event.target.closest(".public-reel-card");

        if (!card) return;

        const video = card.querySelector("video");

        if (video) {
            video.pause();

            try {
                video.currentTime = 0;
            } catch (error) {}
        }
    });

    publicReelsContainer?.addEventListener("click", event => {
        const card = event.target.closest(".public-reel-card");

        if (!card) return;

        openPublicReelModal(card.dataset.reelId);
    });

    /* ==========================================
       CREATE PUBLIC REEL DETAILS MODAL
    ========================================== */

    function createPublicReelModal() {
        if (document.getElementById("publicReelDetailModal")) {
            publicReelModal =
                document.getElementById("publicReelDetailModal");

            return;
        }

        publicReelModal = document.createElement("div");
        publicReelModal.id = "publicReelDetailModal";
        publicReelModal.className = "public-reel-modal";

        publicReelModal.innerHTML = `
            <div class="public-reel-modal-overlay"></div>

            <div class="public-reel-modal-content">

                <div class="public-reel-video-area">
                    <video
                        id="publicReelDetailVideo"
                        controls
                        playsinline
                    ></video>
                </div>

                <div class="public-reel-info">

                    <div class="public-reel-modal-header">
                        <div id="publicReelCreator"></div>

                        <button
                            type="button"
                            class="public-reel-close"
                            aria-label="Close"
                        >
                            &times;
                        </button>
                    </div>

                    <div
                        class="public-reel-details-scroll"
                        id="publicReelModalBody"
                    >
                        Loading reel...
                    </div>

                </div>

            </div>
        `;

        document.body.appendChild(publicReelModal);

        publicReelModalBody =
            publicReelModal.querySelector("#publicReelModalBody");

        publicReelModalOverlay =
            publicReelModal.querySelector(
                ".public-reel-modal-overlay"
            );

        closePublicReelModalButton =
            publicReelModal.querySelector(".public-reel-close");

        closePublicReelModalButton.addEventListener(
            "click",
            closePublicReelDetailModal
        );

        publicReelModalOverlay.addEventListener(
            "click",
            closePublicReelDetailModal
        );

        publicReelModalBody.addEventListener(
            "click",
            handlePublicReelModalClick
        );

        publicReelModalBody.addEventListener(
            "submit",
            handlePublicReelModalSubmit
        );
    }

    /* ==========================================
       OPEN PUBLIC REEL MODAL
    ========================================== */

    async function openPublicReelModal(reelId) {
        if (!publicReelModal) {
            createPublicReelModal();
        }

        activePublicReelId = String(reelId);

        publicReelModal.classList.add("show");
        document.body.style.overflow = "hidden";

        publicReelModalBody.innerHTML = `
            <p>Loading reel details...</p>
        `;

        try {
            const data = await apiRequest(
                `/reels/${encodeURIComponent(reelId)}`
            );

            const reel = data.reel;

            if (!reel) {
                throw new Error("Reel not found.");
            }

            const existingIndex = publicReels.findIndex(
                item => String(item._id) === String(reel._id)
            );

            if (existingIndex !== -1) {
                publicReels[existingIndex] = reel;
            } else {
                publicReels.push(reel);
            }

            renderPublicReelModal(reel);

        } catch (error) {
            console.error("Public Reel Details Error:", error);

            publicReelModalBody.innerHTML = `
                <p>${escapeHTML(error.message)}</p>
            `;
        }
    }

    /* ==========================================
       RENDER PUBLIC REEL DETAILS
    ========================================== */

    function renderPublicReelModal(reel) {
        if (!publicReelModal || !publicReelModalBody) return;

        const video = publicReelModal.querySelector(
            "#publicReelDetailVideo"
        );

        const creator = reel.user || {};

        const videoPath =
            reel.video || reel.videoUrl || reel.url || "";

        if (video) {
            video.pause();
            video.src = getImageURL(videoPath);
            video.load();
            video.play().catch(() => {});
        }

        const creatorElement =
            publicReelModal.querySelector("#publicReelCreator");

        if (creatorElement) {
            creatorElement.innerHTML = `
                <div class="public-reel-creator">

                    ${getAvatarHTML(
                        creator,
                        "post-comment-avatar"
                    )}

                    <div>
                        <strong>
                            ${escapeHTML(
                                creator.name || "AURIVA User"
                            )}
                        </strong>

                        <small>
                            @${escapeHTML(
                                creator.username || "user"
                            )}
                        </small>
                    </div>

                </div>
            `;
        }

        const likes = Array.isArray(reel.likes)
            ? reel.likes
            : [];

        const comments = Array.isArray(reel.comments)
            ? reel.comments
            : [];

        publicReelModalBody.innerHTML = `
            <p class="public-reel-caption">
                ${escapeHTML(reel.caption || "No caption.")}
            </p>

            ${
                Array.isArray(reel.hashtags) && reel.hashtags.length
                    ? `
                        <p class="public-reel-caption">
                            ${reel.hashtags.map(tag =>
                                `#${escapeHTML(String(tag).replace(/^#/, ""))}`
                            ).join(" ")}
                        </p>
                    `
                    : ""
            }

            <div class="public-reel-stats">
                <span>▶ ${Number(reel.views || 0)} Views</span>
                <span>♥ ${likes.length} Likes</span>
                <span>💬 ${comments.length} Comments</span>
            </div>

            <p class="post-detail-date">
                ${escapeHTML(formatDate(reel.createdAt))}
            </p>

            <section class="public-reel-liked-section">
                <h4>Liked By</h4>

                <div id="publicReelLikedByList">
                    ${
                        likes.length
                            ? likes.map(like => {
                                const user =
                                    typeof like === "object"
                                        ? like
                                        : null;

                                if (!user) return "";

                                return `
                                    <div class="public-reel-liked-user">

                                        ${getAvatarHTML(
                                            user,
                                            "post-liked-avatar"
                                        )}

                                        <div>
                                            <strong>
                                                ${escapeHTML(
                                                    user.name || "User"
                                                )}
                                            </strong>

                                            <small>
                                                @${escapeHTML(
                                                    user.username || "user"
                                                )}
                                            </small>
                                        </div>

                                    </div>
                                `;
                            }).join("")
                            : "<p>No likes yet.</p>"
                    }
                </div>
            </section>

            <section class="public-reel-comments-section">

                <h4>Comments</h4>

                <div id="publicReelCommentsList">
                    ${renderPublicReelComments(comments, reel._id)}
                </div>

                <form
                    class="public-reel-comment-form"
                    id="publicReelCommentForm"
                    data-reel-id="${escapeHTML(reel._id)}"
                >

                    <input
                        type="text"
                        name="comment"
                        maxlength="500"
                        placeholder="Write a comment..."
                        required
                    >

                    <button type="submit">Post</button>

                </form>

            </section>
        `;
    }

    /* ==========================================
       RENDER REEL COMMENTS AND REPLIES
    ========================================== */

    function renderPublicReelComments(comments, reelId) {
        if (!Array.isArray(comments) || !comments.length) {
            return `
                <p class="post-no-comments">
                    No comments yet. Be the first!
                </p>
            `;
        }

        return comments.map(comment => {
            const replies = Array.isArray(comment.replies)
                ? comment.replies
                : [];

            return `
                <div class="public-reel-comment">

                    ${getAvatarHTML(
                        comment.user,
                        "post-comment-avatar"
                    )}

                    <div class="public-reel-comment-content">

                        <strong>
                            @${escapeHTML(
                                getUserName(comment.user)
                            )}
                        </strong>

                        <p>${escapeHTML(comment.text)}</p>

                        <small>
                            ${escapeHTML(
                                formatDate(comment.createdAt)
                            )}
                        </small>

                        <br>

                        <button
                            type="button"
                            class="public-reel-reply-toggle"
                            data-comment-id="${escapeHTML(comment._id)}"
                        >
                            Reply
                        </button>

                        ${
                            replies.map(reply => `
                                <div class="public-reel-reply">

                                    <strong>
                                        @${escapeHTML(
                                            getUserName(reply.user)
                                        )}
                                    </strong>

                                    <p>
                                        ${escapeHTML(reply.text)}
                                    </p>

                                    <small>
                                        ${escapeHTML(
                                            formatDate(reply.createdAt)
                                        )}
                                    </small>

                                </div>
                            `).join("")
                        }

                        <form
                            class="public-reel-reply-form"
                            data-reel-id="${escapeHTML(reelId)}"
                            data-comment-id="${escapeHTML(comment._id)}"
                            hidden
                        >

                            <input
                                type="text"
                                name="reply"
                                maxlength="500"
                                placeholder="Write a reply..."
                                required
                            >

                            <button type="submit">Reply</button>

                        </form>

                    </div>

                </div>
            `;
        }).join("");
    }

    /* ==========================================
       REEL MODAL CLICK EVENTS
    ========================================== */

    async function handlePublicReelModalClick(event) {
        const replyButton =
            event.target.closest(".public-reel-reply-toggle");

        if (replyButton) {
            const commentContent =
                replyButton.closest(
                    ".public-reel-comment-content"
                );

            const replyForm =
                commentContent?.querySelector(
                    ".public-reel-reply-form"
                );

            if (replyForm) {
                replyForm.hidden = !replyForm.hidden;

                if (!replyForm.hidden) {
                    replyForm.querySelector("input")?.focus();
                }
            }
        }
    }

    /* ==========================================
       REEL MODAL COMMENT / REPLY SUBMIT
    ========================================== */

    async function handlePublicReelModalSubmit(event) {
        const commentForm =
            event.target.closest("#publicReelCommentForm");

        if (commentForm) {
            event.preventDefault();

            const reelId = commentForm.dataset.reelId;

            const input = commentForm.querySelector(
                'input[name="comment"]'
            );

            const text = input?.value.trim();

            if (!text) return;

            const submitButton =
                commentForm.querySelector("button");

            submitButton.disabled = true;

            try {
                await apiRequest(
                    `/reels/${encodeURIComponent(reelId)}/comments`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({ text })
                    }
                );

                await refreshPublicReelModal(reelId);

            } catch (error) {
                alert(error.message);

            } finally {
                submitButton.disabled = false;
            }

            return;
        }

        const replyForm =
            event.target.closest(".public-reel-reply-form");

        if (replyForm) {
            event.preventDefault();

            const reelId = replyForm.dataset.reelId;
            const commentId = replyForm.dataset.commentId;

            const input = replyForm.querySelector(
                'input[name="reply"]'
            );

            const text = input?.value.trim();

            if (!text) return;

            const submitButton =
                replyForm.querySelector("button");

            submitButton.disabled = true;

            try {
                await apiRequest(
                    `/reels/${encodeURIComponent(reelId)}/comments/${encodeURIComponent(commentId)}/replies`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({ text })
                    }
                );

                await refreshPublicReelModal(reelId);

            } catch (error) {
                alert(error.message);

            } finally {
                submitButton.disabled = false;
            }
        }
    }

    /* ==========================================
       REFRESH REEL MODAL
    ========================================== */

    async function refreshPublicReelModal(reelId) {
        try {
            const data = await apiRequest(
                `/reels/${encodeURIComponent(reelId)}`
            );

            if (!data.reel) {
                throw new Error("Unable to refresh reel.");
            }

            const index = publicReels.findIndex(
                reel => String(reel._id) === String(reelId)
            );

            if (index !== -1) {
                publicReels[index] = data.reel;
            }

            renderPublicReelModal(data.reel);
            renderPublicReels();

        } catch (error) {
            alert(error.message);
        }
    }

    /* ==========================================
       CLOSE REEL MODAL
    ========================================== */

    function closePublicReelDetailModal() {
        if (!publicReelModal) return;

        const video = publicReelModal.querySelector(
            "#publicReelDetailVideo"
        );

        if (video) {
            video.pause();
            video.removeAttribute("src");
            video.load();
        }

        publicReelModal.classList.remove("show");

        document.body.style.overflow = "";

        activePublicReelId = null;
    }

    /* ==========================================
       FOLLOWERS / FOLLOWING MODAL
    ========================================== */

    async function openFollowModal(type) {
        if (!followModal || !followModalTitle || !followList) {
            return;
        }

        followModalTitle.textContent =
            type === "followers" ? "Followers" : "Following";

        followList.innerHTML = "<p>Loading...</p>";

        followModal.classList.add("show");

        try {
            const data = await apiRequest(
                `/users/${encodeURIComponent(profileUserId)}/${type}`
            );

            const users = Array.isArray(data[type])
                ? data[type]
                : [];

            if (!users.length) {
                followList.innerHTML =
                    "<p>No users found.</p>";

                return;
            }

            followList.innerHTML = users.map(user => {
                const userId = getUserId(user);

                const avatar = user.profilePicture
                    ? getImageURL(user.profilePicture)
                    : "";

                return `
                    <a
                        class="public-follow-user"
                        href="public-profile.html?id=${encodeURIComponent(userId)}"
                    >

                        ${
                            avatar
                                ? `
                                    <img
                                        src="${escapeHTML(avatar)}"
                                        alt="Profile"
                                        loading="lazy"
                                    >
                                `
                                : `
                                    <div class="public-follow-avatar">
                                        ${escapeHTML(
                                            (user.name || "U")
                                                .charAt(0)
                                                .toUpperCase()
                                        )}
                                    </div>
                                `
                        }

                        <div>
                            <strong>
                                ${escapeHTML(user.username || "")}
                            </strong>

                            <span>
                                ${escapeHTML(user.name || "")}
                            </span>
                        </div>

                    </a>
                `;
            }).join("");

        } catch (error) {
            followList.innerHTML =
                `<p>${escapeHTML(error.message)}</p>`;
        }
    }

    document.getElementById("publicFollowersCount")
        ?.closest(".public-stat")
        ?.addEventListener("click", () => {
            openFollowModal("followers");
        });

    document.getElementById("publicFollowingCount")
        ?.closest(".public-stat")
        ?.addEventListener("click", () => {
            openFollowModal("following");
        });

    document.getElementById("closePublicFollowModal")
        ?.addEventListener("click", () => {
            followModal?.classList.remove("show");
        });

    followModal?.addEventListener("click", event => {
        if (event.target === followModal) {
            followModal.classList.remove("show");
        }
    });

})();
