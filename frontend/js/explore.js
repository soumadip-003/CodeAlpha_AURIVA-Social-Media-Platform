
/* ==========================================
   AURIVA - VERTICAL EXPLORE FEED
========================================== */

const API_BASE_URL = "http://localhost:5000/api";
const SERVER_URL = "http://localhost:5000";

const token = localStorage.getItem("aurivaToken");

if (!token) {
    window.location.href = "index.html";
}

// ==========================================
// DOM ELEMENTS
// ==========================================

const postFeed = document.getElementById("postFeed");
const feedLoading = document.getElementById("feedLoading");
const feedError = document.getElementById("feedError");
const feedErrorText = document.getElementById("feedErrorText");
const feedEmpty = document.getElementById("feedEmpty");
const feedMore = document.getElementById("feedMore");
const feedEnd = document.getElementById("feedEnd");

const exploreSearch = document.getElementById("exploreSearch");
const clearSearch = document.getElementById("clearSearch");

const feedTabs = document.querySelectorAll(".feed-tab");

const commentsModal = document.getElementById("commentsModal");
const commentsList = document.getElementById("commentsList");
const commentForm = document.getElementById("commentForm");
const commentInput = document.getElementById("commentInput");

let likesList = document.getElementById("likesList");

if (!likesList && commentsList) {
    likesList = document.createElement("div");
    likesList.id = "likesList";
    likesList.className = "likes-list";
    commentsList.parentNode.insertBefore(likesList, commentsList);
}

// ==========================================
// STATE
// ==========================================

let allPosts = [];
let allReels = [];

let currentTab = "for-you";
let currentSearch = "";

let activeContent = null;
let activeContentType = null;

let reelNextCursor = null;
let reelHasMore = false;

let isLoadingReels = false;
let isLoadingFeed = false;

let toastTimer = null;
let likesRequestId = 0;

let savedPostIds = new Set();
let savedReelIds = new Set();
let bookmarkRequests = new Set();

let followingUserIds = new Set();
let followRequests = new Set();

let reportTarget = null;
let isSubmittingReport = false;

// ==========================================
// USER HELPERS
// ==========================================

function getCurrentUser() {
    try {
        return JSON.parse(localStorage.getItem("aurivaUser")) || {};
    } catch {
        return {};
    }
}

function getCurrentUserId() {
    const user = getCurrentUser();
    return user._id || user.id || null;
}

function getUserName(user) {
    if (!user || typeof user !== "object") {
        return "AURIVA User";
    }

    return user.name || user.username || "AURIVA User";
}

function getUsername(user) {
    if (!user || typeof user !== "object") {
        return "auriva_user";
    }

    return user.username || "auriva_user";
}

function getImageURL(path) {
    if (!path) return "";

    path = String(path);

    if (
        path.startsWith("http://") ||
        path.startsWith("https://") ||
        path.startsWith("data:")
    ) {
        return path;
    }

    return `${SERVER_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function getLikes(item) {
    return Array.isArray(item.likes) ? item.likes : [];
}

function getComments(item) {
    return Array.isArray(item.comments) ? item.comments : [];
}

function getLikeCount(item) {
    if (typeof item._displayLikesCount === "number") {
        return item._displayLikesCount;
    }

    return getLikes(item).length;
}

function getCommentCount(item) {
    return getComments(item).length;
}

function isLiked(item) {
    const userId = getCurrentUserId();

    if (!userId) return false;

    return getLikes(item).some(like => {
        const id = typeof like === "object" ? like._id : like;
        return String(id) === String(userId);
    });
}

function isBookmarked(item) {
    if (!item || !item._id) return false;

    const id = String(item._id);

    return item.contentType === "reel"
        ? savedReelIds.has(id)
        : savedPostIds.has(id);
}

function getTimeAgo(dateValue) {
    if (!dateValue) return "";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) return "";

    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;

    return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short"
    });
}

// ==========================================
// API HELPER
// ==========================================

async function apiRequest(endpoint, options = {}) {
    const headers = {
        Authorization: `Bearer ${token}`,
        ...(options.headers || {})
    };

    if (options.body && !(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
        localStorage.removeItem("aurivaToken");
        localStorage.removeItem("aurivaUser");
        window.location.href = "index.html";

        throw new Error("Your session has expired. Please login again.");
    }

    if (!response.ok || data.success === false) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// ==========================================
// UI HELPERS
// ==========================================

function showToast(message) {
    const toast = document.getElementById("feedToast");

    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2500);
}

function showLoading() {
    feedLoading.classList.remove("hidden");
    feedError.classList.add("hidden");
    feedEmpty.classList.add("hidden");
    postFeed.innerHTML = "";
}

function hideLoading() {
    feedLoading.classList.add("hidden");
}

function showError(message) {
    hideLoading();
    feedError.classList.remove("hidden");
    feedErrorText.textContent = message;
    postFeed.innerHTML = "";
}

function updateEmptyState() {
    const hasPosts = postFeed.children.length > 0;
    feedEmpty.classList.toggle("hidden", hasPosts);
}

// ==========================================
// FETCH FOLLOWING USERS
// ==========================================

async function fetchFollowingUsers() {
    const currentUserId = getCurrentUserId();

    if (!currentUserId) return;

    try {
        const data = await apiRequest(
            `/users/${encodeURIComponent(currentUserId)}/following`
        );

        const following = Array.isArray(data.following)
            ? data.following
            : [];

        followingUserIds = new Set(
            following
                .map(user => {
                    return String(
                        typeof user === "object"
                            ? user._id
                            : user
                    );
                })
                .filter(Boolean)
        );

    } catch (error) {
        console.error("Fetch Following Error:", error);
    }
}

// ==========================================
// FETCH SAVED POSTS AND REELS
// ==========================================

async function fetchSavedContent() {
    const results = await Promise.allSettled([
        apiRequest("/bookmarks"),
        apiRequest("/bookmarks/reels")
    ]);

    if (results[0].status === "fulfilled") {
        const bookmarks = results[0].value.bookmarks || [];

        savedPostIds = new Set(
            bookmarks
                .filter(bookmark => bookmark.post)
                .map(bookmark => {
                    const post = bookmark.post;

                    return String(
                        typeof post === "object" ? post._id : post
                    );
                })
                .filter(Boolean)
        );
    } else {
        console.error("Fetch Saved Posts Error:", results[0].reason);
    }

    if (results[1].status === "fulfilled") {
        const bookmarks = results[1].value.bookmarks || [];

        savedReelIds = new Set(
            bookmarks
                .filter(bookmark => bookmark.reel)
                .map(bookmark => {
                    const reel = bookmark.reel;

                    return String(
                        typeof reel === "object" ? reel._id : reel
                    );
                })
                .filter(Boolean)
        );
    } else {
        console.error("Fetch Saved Reels Error:", results[1].reason);
    }
}

// ==========================================
// FETCH POSTS
// ==========================================

async function fetchPosts() {
    const data = await apiRequest("/posts");

    if (!Array.isArray(data.posts)) {
        throw new Error("Invalid posts response from server.");
    }

    allPosts = data.posts.map(post => ({
        ...post,
        contentType: "post"
    }));
}

// ==========================================
// FETCH REELS
// ==========================================

async function fetchReels(reset = false) {
    if (isLoadingReels || (!reset && !reelHasMore)) {
        return;
    }

    isLoadingReels = true;

    try {
        let endpoint = "/reels?limit=10";

        if (!reset && reelNextCursor) {
            endpoint += `&before=${encodeURIComponent(reelNextCursor)}`;
        }

        const data = await apiRequest(endpoint);

        if (!Array.isArray(data.reels)) {
            throw new Error("Invalid reels response from server.");
        }

        const reels = data.reels.map(reel => ({
            ...reel,
            contentType: "reel"
        }));

        if (reset) {
            allReels = reels;
        } else {
            const existingIds = new Set(
                allReels.map(reel => String(reel._id))
            );

            allReels.push(
                ...reels.filter(reel => !existingIds.has(String(reel._id)))
            );
        }

        reelNextCursor = data.nextCursor || null;
        reelHasMore = Boolean(data.hasMore);

    } finally {
        isLoadingReels = false;
    }
}

// ==========================================
// INITIAL LOAD
// ==========================================

async function loadFeed() {
    if (isLoadingFeed) return;

    isLoadingFeed = true;
    showLoading();

    try {
        await Promise.all([
            fetchPosts(),
            fetchReels(true),
            fetchSavedContent(),
            fetchFollowingUsers()
        ]);

        hideLoading();
        renderFeed();

    } catch (error) {
        console.error("AURIVA Explore Error:", error);
        showError(error.message);

    } finally {
        isLoadingFeed = false;
    }
}

// ==========================================
// SEARCH
// ==========================================

function matchesSearch(item) {
    if (!currentSearch) return true;

    const user = item.user || {};

    const text = [
        item.caption || "",
        user.name || "",
        user.username || "",
        ...(item.hashtags || [])
    ].join(" ").toLowerCase();

    return text.includes(currentSearch.toLowerCase());
}

function getVisibleContent() {
    let content = [];

    if (currentTab === "posts") {
        content = allPosts.filter(matchesSearch);
    } else if (currentTab === "reels") {
        content = allReels.filter(matchesSearch);
    } else {
        content = [
            ...allPosts.filter(matchesSearch),
            ...allReels.filter(matchesSearch)
        ];
    }

    return content.sort((a, b) => {
        return new Date(b.createdAt) - new Date(a.createdAt);
    });
}

// ==========================================
// FOLLOW BUTTON HTML
// ==========================================

function createFollowButton(user) {
    const currentUserId = getCurrentUserId();

    if (!user || !user._id) return "";

    // নিজের পোস্টে Follow button দেখাবে না
    if (String(user._id) === String(currentUserId)) {
        return "";
    }

    const isFollowing = followingUserIds.has(String(user._id));

    return `
        <button
            class="follow-user-btn ${isFollowing ? "following" : ""}"
            type="button"
            data-user-id="${escapeHTML(user._id)}"
        >
            ${isFollowing ? "Following" : "Follow"}
        </button>
    `;
}

// ==========================================
// POST OPTIONS MENU HTML
// ==========================================

function createPostMenu() {
    return `
        <div class="post-header-actions">

            <div class="follow-button-container">
                <!-- Follow button is inserted separately -->
            </div>

            <div class="post-menu-wrapper">

                <button
                    class="post-menu"
                    type="button"
                    title="More options"
                    aria-label="More options"
                    aria-expanded="false"
                >
                    ···
                </button>

                <div class="post-options-menu hidden">

                    <button type="button" data-menu-action="report">
                        <span>⚑</span>
                        Report
                    </button>

                    <button type="button" data-menu-action="share">
                        <span>➤</span>
                        Share to
                    </button>

                    <button type="button" data-menu-action="copy">
                        <span>▣</span>
                        Copy link
                    </button>

                </div>

            </div>

        </div>
    `;
}

// ==========================================
// RENDER FEED
// ==========================================

function renderFeed() {
    postFeed.innerHTML = "";

    feedError.classList.add("hidden");
    feedEnd.classList.add("hidden");

    const content = getVisibleContent();

    content.forEach(item => {
        postFeed.appendChild(createFeedCard(item));
    });

    updateEmptyState();

    if (currentTab === "reels" && reelHasMore && !currentSearch) {
        feedEnd.classList.add("hidden");
    }

    if (currentTab !== "reels" && currentTab !== "for-you") {
        feedEnd.classList.toggle("hidden", content.length === 0);
    }
}

// ==========================================
// CREATE FEED CARD
// ==========================================

function createFeedCard(item) {
    const type = item.contentType;
    const isReel = type === "reel";
    const user = item.user || {};

    const card = document.createElement("article");

    card.className = "feed-post";
    card.dataset.id = item._id;
    card.dataset.type = type;

    const avatarURL = getImageURL(user.profilePicture);

    const mediaURL = getImageURL(
        isReel ? item.video : item.image
    );

    const avatar = avatarURL
        ? `
            <img
                src="${escapeHTML(avatarURL)}"
                alt=""
                onerror="this.style.display='none'"
            >
        `
        : `<span class="avatar-fallback">✦</span>`;

    const media = isReel
        ? `
            <div class="post-media reel-media">
                <span class="reel-label">▶ REEL</span>
                <video
                    src="${escapeHTML(mediaURL)}"
                    controls
                    playsinline
                    preload="metadata"
                ></video>
            </div>
        `
        : mediaURL
            ? `
                <div class="post-media">
                    <img
                        src="${escapeHTML(mediaURL)}"
                        alt="Post by ${escapeHTML(getUserName(user))}"
                        loading="lazy"
                    >
                </div>
            `
            : `
                <div class="post-media post-no-image">
                    <p>No image available</p>
                </div>
            `;

    const liked = isLiked(item);
    const bookmarked = isBookmarked(item);

    const commentPreview = getComments(item)
        .slice(0, 1)
        .map(comment => `
            <div class="post-comment-preview">
                <strong>${escapeHTML(getUsername(comment.user))}</strong>
                ${escapeHTML(comment.text || "")}
            </div>
        `).join("");

    const caption = escapeHTML(item.caption || "");

    card.innerHTML = `
        <div class="post-header">

            <a
                class="post-author-link"
                href="public-profile.html?id=${encodeURIComponent(user._id || "")}"
                ${!user._id ? 'aria-disabled="true"' : ""}
            >
                <div class="post-avatar">
                    ${avatar}
                </div>

                <div class="post-user-info">
                    <div class="post-username">
                        ${escapeHTML(getUsername(user))}
                    </div>

                    <div class="post-time">
                        ${escapeHTML(getTimeAgo(item.createdAt))}
                    </div>
                </div>
            </a>

            ${createPostMenu()}

        </div>

        ${media}

        <div class="post-actions">

            <button
                class="post-action like-action ${liked ? "liked" : ""}"
                type="button"
                aria-label="Like"
                title="Like"
            >
                <span class="action-icon">${liked ? "♥" : "♡"}</span>
            </button>

            <button
                class="post-action comment-action"
                type="button"
                aria-label="Comment"
                title="Comment"
            >
                <span class="action-icon">▢</span>
            </button>

            <button
                class="post-action share-action"
                type="button"
                aria-label="Share"
                title="Share"
            >
                <span class="action-icon">➤</span>
            </button>

            <button
                class="post-action bookmark-action ${bookmarked ? "saved" : ""}"
                type="button"
                aria-label="${bookmarked ? "Remove from saved" : "Save"}"
                title="${bookmarked ? "Remove from saved" : "Save"}"
                aria-pressed="${bookmarked}"
            >
                <span class="action-icon">${bookmarked ? "◆" : "♧"}</span>
            </button>

        </div>

        <div class="post-likes">
            ${getLikeCount(item).toLocaleString("en-IN")} likes
        </div>

        ${caption ? `
            <div class="post-caption">
                <span class="caption-username">
                    ${escapeHTML(getUsername(user))}
                </span>
                ${caption}
            </div>
        ` : ""}

        <button class="view-comments" type="button">
            View all ${getCommentCount(item)} comments
        </button>

        ${commentPreview}
    `;

    // Follow button
    const followContainer = card.querySelector(".follow-button-container");

    if (followContainer) {
        followContainer.innerHTML = createFollowButton(user);
    }

    return card;
}

// ==========================================
// FIND CONTENT
// ==========================================

function findContent(id, type) {
    const list = type === "reel" ? allReels : allPosts;

    return list.find(item => String(item._id) === String(id));
}

// ==========================================
// FOLLOW / UNFOLLOW
// ==========================================

async function toggleFollow(button) {
    const userId = button.dataset.userId;

    if (!userId) return;

    const requestKey = String(userId);

    if (followRequests.has(requestKey)) return;

    const wasFollowing = followingUserIds.has(requestKey);

    followRequests.add(requestKey);
    button.disabled = true;

    try {
        const data = await apiRequest(
            `/users/${encodeURIComponent(userId)}/follow`,
            {
                method: "PUT"
            }
        );

        const isFollowing = typeof data.isFollowing === "boolean"
            ? data.isFollowing
            : !wasFollowing;

        if (isFollowing) {
            followingUserIds.add(requestKey);
        } else {
            followingUserIds.delete(requestKey);
        }

        // একই user-এর সব Follow button update
        document.querySelectorAll(".follow-user-btn").forEach(item => {
            if (String(item.dataset.userId) !== requestKey) return;

            item.textContent = isFollowing ? "Following" : "Follow";
            item.classList.toggle("following", isFollowing);
        });

        showToast(
            isFollowing
                ? "You are now following this user."
                : "You unfollowed this user."
        );

    } catch (error) {
        showToast(error.message);

    } finally {
        followRequests.delete(requestKey);
        button.disabled = false;
    }
}

// ==========================================
// LIKE / UNLIKE
// ==========================================

async function toggleLike(card) {
    const id = card.dataset.id;
    const type = card.dataset.type;

    const item = findContent(id, type);

    if (!item) return;

    const button = card.querySelector(".like-action");
    const icon = button.querySelector(".action-icon");
    const likesText = card.querySelector(".post-likes");

    button.disabled = true;

    try {
        const endpoint = type === "reel"
            ? `/reels/${id}/like`
            : `/posts/${id}/like`;

        const data = await apiRequest(endpoint, {
            method: "PUT"
        });

        const userId = getCurrentUserId();

        if (data.isLiked) {
            if (userId) {
                item.likes = [...getLikes(item), userId];
            }
        } else if (userId) {
            item.likes = getLikes(item).filter(like => {
                const likeId = typeof like === "object" ? like._id : like;
                return String(likeId) !== String(userId);
            });
        }

        if (typeof data.likesCount === "number") {
            item._displayLikesCount = data.likesCount;
        }

        button.classList.toggle("liked", data.isLiked);
        icon.textContent = data.isLiked ? "♥" : "♡";

        likesText.textContent =
            `${getLikeCount(item).toLocaleString("en-IN")} likes`;

    } catch (error) {
        showToast(error.message);

    } finally {
        button.disabled = false;
    }
}

// ==========================================
// SAVE / UNSAVE POST OR REEL
// ==========================================

async function toggleBookmark(card) {
    const id = card.dataset.id;
    const type = card.dataset.type;

    const item = findContent(id, type);

    if (!item) return;

    const requestKey = `${type}-${id}`;

    if (bookmarkRequests.has(requestKey)) return;

    const button = card.querySelector(".bookmark-action");
    const icon = button.querySelector(".action-icon");

    const isSaved = isBookmarked(item);

    bookmarkRequests.add(requestKey);
    button.disabled = true;

    try {
        const endpoint = type === "reel"
            ? `/bookmarks/reels/${encodeURIComponent(id)}`
            : `/bookmarks/${encodeURIComponent(id)}`;

        const data = await apiRequest(endpoint, {
            method: isSaved ? "DELETE" : "POST"
        });

        const nowSaved = data.isBookmarked === false
            ? false
            : !isSaved;

        if (type === "reel") {
            if (nowSaved) {
                savedReelIds.add(String(id));
            } else {
                savedReelIds.delete(String(id));
            }
        } else {
            if (nowSaved) {
                savedPostIds.add(String(id));
            } else {
                savedPostIds.delete(String(id));
            }
        }

        button.classList.toggle("saved", nowSaved);
        button.setAttribute("aria-pressed", String(nowSaved));
        button.setAttribute(
            "aria-label",
            nowSaved ? "Remove from saved" : "Save"
        );
        button.setAttribute(
            "title",
            nowSaved ? "Remove from saved" : "Save"
        );

        icon.textContent = nowSaved ? "◆" : "♧";

        showToast(
            nowSaved
                ? (type === "reel" ? "Reel saved successfully!" : "Post saved successfully!")
                : (type === "reel" ? "Reel removed from saved." : "Post removed from saved.")
        );

    } catch (error) {
        console.error("Bookmark Error:", error);
        showToast(error.message);

    } finally {
        bookmarkRequests.delete(requestKey);
        button.disabled = false;
    }
}

// ==========================================
// CONTENT URL
// ==========================================

function getContentURL(id, type) {
    const url = new URL(
        type === "reel" ? "reels.html" : "post.html",
        window.location.href
    );

    url.searchParams.set("id", id);

    return url.href;
}

// ==========================================
// SHARE CONTENT
// ==========================================

async function shareContent(id, type) {
    const url = getContentURL(id, type);

    try {
        if (navigator.share) {
            await navigator.share({
                title: "AURIVA",
                text: "Check out this content on AURIVA",
                url
            });
        } else {
            await copyText(url);
            showToast("Link copied!");
        }
    } catch (error) {
        if (error.name !== "AbortError") {
            showToast("Unable to share this content.");
        }
    }
}

// ==========================================
// COPY TEXT
// ==========================================

async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return;
    }

    const textarea = document.createElement("textarea");

    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";

    document.body.appendChild(textarea);

    textarea.select();

    const successful = document.execCommand("copy");

    textarea.remove();

    if (!successful) {
        throw new Error("Unable to copy link.");
    }
}

// ==========================================
// COPY CONTENT LINK
// ==========================================

async function copyContentLink(id, type) {
    try {
        const url = getContentURL(id, type);

        await copyText(url);

        showToast("Link copied successfully!");

    } catch (error) {
        showToast(error.message || "Unable to copy link.");
    }
}

// ==========================================
// REPORT MODAL
// ==========================================

function ensureReportModal() {
    let modal = document.getElementById("reportModal");

    if (modal) return modal;

    modal = document.createElement("div");

    modal.id = "reportModal";
    modal.className = "report-modal hidden";

    modal.innerHTML = `
        <div class="report-backdrop"></div>

        <div class="report-panel">

            <div class="report-header">
                <div>
                    <h3>Report content</h3>
                    <p>Help us keep AURIVA safe.</p>
                </div>

                <button
                    type="button"
                    class="report-close"
                    aria-label="Close report"
                >
                    ×
                </button>
            </div>

            <form id="reportForm">

                <label for="reportReason">
                    Why are you reporting this?
                </label>

                <select id="reportReason" name="reason" required>
                    <option value="">Select a reason</option>
                    <option value="Spam">Spam</option>
                    <option value="Harassment or bullying">Harassment or bullying</option>
                    <option value="Hate speech">Hate speech</option>
                    <option value="Nudity or sexual content">Nudity or sexual content</option>
                    <option value="Violence or dangerous content">Violence or dangerous content</option>
                    <option value="Scam or fraud">Scam or fraud</option>
                    <option value="False information">False information</option>
                    <option value="Other">Other</option>
                </select>

                <label for="reportDetails">
                    Additional details <span>(optional)</span>
                </label>

                <textarea
                    id="reportDetails"
                    name="details"
                    rows="4"
                    maxlength="2000"
                    placeholder="Tell us more about the issue..."
                ></textarea>

                <button
                    type="submit"
                    class="report-submit"
                >
                    Submit Report
                </button>

            </form>

        </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector(".report-close").addEventListener(
        "click",
        closeReportModal
    );

    modal.querySelector(".report-backdrop").addEventListener(
        "click",
        closeReportModal
    );

    modal.querySelector("#reportForm").addEventListener(
        "submit",
        submitReport
    );

    return modal;
}

function openReportModal(item) {
    const currentUserId = getCurrentUserId();
    const reportedUserId = item?.user?._id;

    if (!reportedUserId) {
        showToast("Unable to identify the content owner.");
        return;
    }

    if (String(reportedUserId) === String(currentUserId)) {
        showToast("You cannot report your own content.");
        return;
    }

    reportTarget = {
        reportedUser: String(reportedUserId),
        contentId: String(item._id),
        context: item.contentType === "reel" ? "reel" : "post"
    };

    const modal = ensureReportModal();

    modal.querySelector("#reportForm").reset();

    modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
}

function closeReportModal() {
    const modal = document.getElementById("reportModal");

    if (!modal) return;

    modal.classList.add("hidden");

    if (!commentsModal || commentsModal.classList.contains("hidden")) {
        document.body.style.overflow = "";
    }

    reportTarget = null;
    isSubmittingReport = false;
}

async function submitReport(event) {
    event.preventDefault();

    if (!reportTarget || isSubmittingReport) return;

    const form = event.currentTarget;
    const submitButton = form.querySelector(".report-submit");

    const reason = form.querySelector("#reportReason").value;
    const details = form.querySelector("#reportDetails").value.trim();

    if (!reason) {
        showToast("Please select a report reason.");
        return;
    }

    isSubmittingReport = true;
    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";

    try {
        await apiRequest("/reports", {
            method: "POST",
            body: JSON.stringify({
                reportedUser: reportTarget.reportedUser,
                reason,
                details,
                context: reportTarget.context
            })
        });

        closeReportModal();
        showToast("Report submitted successfully. Thank you.");

    } catch (error) {
        showToast(error.message);

    } finally {
        isSubmittingReport = false;

        if (submitButton.isConnected) {
            submitButton.disabled = false;
            submitButton.textContent = "Submit Report";
        }
    }
}

// ==========================================
// CLOSE ALL POST MENUS
// ==========================================

function closePostMenus(except = null) {
    document.querySelectorAll(".post-options-menu").forEach(menu => {
        if (menu === except) return;

        menu.classList.add("hidden");

        const button = menu
            .closest(".post-menu-wrapper")
            ?.querySelector(".post-menu");

        button?.setAttribute("aria-expanded", "false");
    });
}

// ==========================================
// POST MENU ACTIONS
// ==========================================

function handlePostMenuAction(action, card) {
    const id = card.dataset.id;
    const type = card.dataset.type;

    const item = findContent(id, type);

    if (!item) {
        showToast("Content not found.");
        return;
    }

    closePostMenus();

    if (action === "report") {
        openReportModal(item);
        return;
    }

    if (action === "share") {
        shareContent(id, type);
        return;
    }

    if (action === "copy") {
        copyContentLink(id, type);
    }
}

// ==========================================
// OPEN COMMENTS
// ==========================================

async function openComments(id, type) {
    const item = findContent(id, type);

    if (!item) return;

    activeContent = item;
    activeContentType = type;

    const requestId = ++likesRequestId;

    commentsModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";

    likesList.innerHTML = `
        <div class="likes-heading">Liked by</div>
        <p class="likes-loading">Loading likes...</p>
    `;

    renderComments();

    try {
        let users = [];

        if (type === "post") {
            const data = await apiRequest(
                `/posts/${encodeURIComponent(id)}/likes`
            );

            users = Array.isArray(data.users) ? data.users : [];

        } else {
            users = getLikes(item).filter(like => {
                return like && typeof like === "object" && like._id;
            });
        }

        if (
            requestId !== likesRequestId ||
            !activeContent ||
            String(activeContent._id) !== String(id) ||
            activeContentType !== type
        ) {
            return;
        }

        renderLikedBy(users);

    } catch (error) {
        console.error("Fetch Likes Error:", error);

        if (requestId === likesRequestId) {
            likesList.innerHTML = `
                <div class="likes-heading">Liked by</div>
                <p class="likes-loading">Unable to load likes.</p>
            `;
        }
    }

    if (commentInput) {
        commentInput.focus();
    }
}

// ==========================================
// CLOSE COMMENTS
// ==========================================

function closeComments() {
    if (commentsModal) {
        commentsModal.classList.add("hidden");
    }

    if (!document.getElementById("reportModal")?.classList.contains("hidden")) {
        return;
    }

    document.body.style.overflow = "";

    activeContent = null;
    activeContentType = null;

    likesRequestId++;
}

document.getElementById("closeComments")?.addEventListener(
    "click",
    closeComments
);

document.getElementById("commentsBackdrop")?.addEventListener(
    "click",
    closeComments
);

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeComments();
        closeReportModal();
        closePostMenus();
    }
});

// ==========================================
// RENDER LIKED BY USERS
// ==========================================

function renderLikedBy(users = []) {
    if (!likesList) return;

    const heading = `
        <div class="likes-heading">
            Liked by
            <span>${users.length}</span>
        </div>
    `;

    if (!users.length) {
        likesList.innerHTML = `
            ${heading}
            <p class="likes-loading">No likes yet.</p>
        `;
        return;
    }

    likesList.innerHTML = `
        ${heading}

        <div class="liked-users-list">
            ${users.map(user => {
                const userId = user._id || "";
                const avatarURL = getImageURL(user.profilePicture);

                const avatar = avatarURL
                    ? `
                        <img
                            src="${escapeHTML(avatarURL)}"
                            alt="${escapeHTML(getUsername(user))}"
                            onerror="this.style.display='none'"
                        >
                    `
                    : `<span class="avatar-fallback">✦</span>`;

                return `
                    <a
                        class="liked-user"
                        href="public-profile.html?id=${encodeURIComponent(userId)}"
                        ${!userId ? 'aria-disabled="true"' : ""}
                    >
                        <div class="liked-user-avatar">
                            ${avatar}
                        </div>

                        <div class="liked-user-info">
                            <strong>${escapeHTML(getUsername(user))}</strong>
                            <span>${escapeHTML(getUserName(user))}</span>
                        </div>
                    </a>
                `;
            }).join("")}
        </div>
    `;
}

// ==========================================
// RENDER COMMENTS
// ==========================================

function renderComments() {
    if (!activeContent) return;

    const comments = getComments(activeContent);

    if (!comments.length) {
        commentsList.innerHTML = `
            <p style="
                text-align:center;
                color:#aaa49a;
                font-size:12px;
                padding:30px 0;
            ">
                No comments yet. Be the first to comment.
            </p>
        `;
        return;
    }

    commentsList.innerHTML = comments.map(comment => {
        const replies = (comment.replies || []).map(reply => `
            <div class="reply-item">
                <div class="comment-user">
                    ${escapeHTML(getUsername(reply.user))}
                </div>

                <div class="comment-text">
                    ${escapeHTML(reply.text || "")}
                </div>
            </div>
        `).join("");

        return `
            <div class="comment-item">

                <div class="comment-user">
                    ${escapeHTML(getUsername(comment.user))}
                </div>

                <div class="comment-text">
                    ${escapeHTML(comment.text || "")}
                </div>

                <div class="reply-list">
                    ${replies}
                </div>

                <button
                    class="comment-reply-button"
                    type="button"
                    data-comment-id="${escapeHTML(comment._id)}"
                >
                    Reply
                </button>

                <form
                    class="reply-form hidden"
                    data-comment-id="${escapeHTML(comment._id)}"
                >
                    <input
                        type="text"
                        placeholder="Write a reply..."
                        maxlength="500"
                        required
                    >

                    <button type="submit">Send</button>
                </form>

            </div>
        `;
    }).join("");
}

// ==========================================
// ADD COMMENT
// ==========================================

commentForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!activeContent) return;

    const text = commentInput.value.trim();

    if (!text) return;

    const submitButton = commentForm.querySelector("button");
    submitButton.disabled = true;

    try {
        const endpoint = activeContentType === "reel"
            ? `/reels/${activeContent._id}/comments`
            : `/posts/${activeContent._id}/comments`;

        const data = await apiRequest(endpoint, {
            method: "POST",
            body: JSON.stringify({ text })
        });

        if (activeContentType === "reel") {
            activeContent.comments = data.comments || [];
        } else if (data.comment) {
            activeContent.comments = [
                ...getComments(activeContent),
                data.comment
            ];
        }

        commentInput.value = "";

        renderComments();
        renderFeed();

    } catch (error) {
        showToast(error.message);

    } finally {
        submitButton.disabled = false;
    }
});

// ==========================================
// ADD REPLY
// ==========================================

commentsList.addEventListener("click", event => {
    const button = event.target.closest(".comment-reply-button");

    if (!button) return;

    const commentId = button.dataset.commentId;

    const form = [
        ...commentsList.querySelectorAll(".reply-form")
    ].find(item => item.dataset.commentId === commentId);

    if (!form) return;

    form.classList.toggle("hidden");
    form.querySelector("input").focus();
});

commentsList.addEventListener("submit", async event => {
    const form = event.target.closest(".reply-form");

    if (!form || !activeContent) return;

    event.preventDefault();

    const text = form.querySelector("input").value.trim();
    const commentId = form.dataset.commentId;

    if (!text) return;

    try {
        const endpoint = activeContentType === "reel"
            ? `/reels/${activeContent._id}/comments/${commentId}/replies`
            : `/posts/${activeContent._id}/comments/${commentId}/replies`;

        const data = await apiRequest(endpoint, {
            method: "POST",
            body: JSON.stringify({ text })
        });

        if (data.comments) {
            activeContent.comments = data.comments;
        } else if (data.reply) {
            const comment = getComments(activeContent).find(
                item => String(item._id) === String(commentId)
            );

            if (comment) {
                comment.replies = comment.replies || [];
                comment.replies.push(data.reply);
            }
        }

        renderComments();
        renderFeed();

    } catch (error) {
        showToast(error.message);
    }
});

// ==========================================
// FEED CLICK EVENTS
// ==========================================

postFeed.addEventListener("click", event => {
    const card = event.target.closest(".feed-post");

    if (!card) return;

    const id = card.dataset.id;
    const type = card.dataset.type;

    // Follow / Unfollow
    const followButton = event.target.closest(".follow-user-btn");

    if (followButton) {
        toggleFollow(followButton);
        return;
    }

    // Three-dot menu
    const menuButton = event.target.closest(".post-menu");

    if (menuButton) {
        const menu = menuButton
            .closest(".post-menu-wrapper")
            ?.querySelector(".post-options-menu");

        if (!menu) return;

        const shouldOpen = menu.classList.contains("hidden");

        closePostMenus(menu);

        menu.classList.toggle("hidden", !shouldOpen);
        menuButton.setAttribute("aria-expanded", String(shouldOpen));

        return;
    }

    // Menu actions
    const menuAction = event.target.closest("[data-menu-action]");

    if (menuAction) {
        handlePostMenuAction(menuAction.dataset.menuAction, card);
        return;
    }

    // Like
    if (event.target.closest(".like-action")) {
        toggleLike(card);
        return;
    }

    // Comments
    if (
        event.target.closest(".comment-action") ||
        event.target.closest(".view-comments")
    ) {
        openComments(id, type);
        return;
    }

    // Share
    if (event.target.closest(".share-action")) {
        shareContent(id, type);
        return;
    }

    // Bookmark
    if (event.target.closest(".bookmark-action")) {
        toggleBookmark(card);
    }
});

// ==========================================
// CLOSE MENU WHEN CLICKING OUTSIDE
// ==========================================

document.addEventListener("click", event => {
    if (
        !event.target.closest(".post-menu-wrapper") &&
        !event.target.closest(".post-options-menu")
    ) {
        closePostMenus();
    }
});

// ==========================================
// TAB SWITCHING
// ==========================================

feedTabs.forEach(tab => {
    tab.addEventListener("click", () => {
        if (tab.dataset.tab === "reels") {
            window.location.href = "reels.html";
            return;
        }

        feedTabs.forEach(item => {
            item.classList.remove("active");
        });

        tab.classList.add("active");

        currentTab = tab.dataset.tab;

        feedEnd.classList.add("hidden");

        renderFeed();
    });
});

// ==========================================
// SEARCH
// ==========================================

exploreSearch.addEventListener("input", () => {
    currentSearch = exploreSearch.value.trim();

    clearSearch.style.display = currentSearch ? "block" : "none";

    renderFeed();
});

clearSearch.addEventListener("click", () => {
    exploreSearch.value = "";
    currentSearch = "";

    clearSearch.style.display = "none";

    renderFeed();
});

// ==========================================
// LOAD MORE REELS ON SCROLL
// ==========================================

async function loadMoreContent() {
    if (
        isLoadingReels ||
        !reelHasMore ||
        currentSearch ||
        (
            currentTab !== "for-you" &&
            currentTab !== "reels"
        )
    ) {
        return;
    }

    feedMore.classList.remove("hidden");

    try {
        await fetchReels(false);
        renderFeed();

    } catch (error) {
        console.error("Load More Error:", error);
        showToast(error.message);

    } finally {
        feedMore.classList.add("hidden");
    }
}

let scrollCheckPending = false;

window.addEventListener("scroll", () => {
    if (scrollCheckPending) return;

    scrollCheckPending = true;

    requestAnimationFrame(() => {
        scrollCheckPending = false;

        const nearBottom =
            window.innerHeight + window.scrollY >=
            document.documentElement.scrollHeight - 700;

        if (nearBottom) {
            loadMoreContent();
        }
    });
});

// ==========================================
// RETRY
// ==========================================

document.getElementById("retryFeed").addEventListener(
    "click",
    loadFeed
);

// ==========================================
// INITIALIZE
// ==========================================

loadFeed();
