/* ==========================================
   AURIVA — REELS SWIPE FEED
========================================== */

const API_BASE_URL = "http://localhost:5000/api";
const SERVER_URL = "http://localhost:5000";

const token = localStorage.getItem("aurivaToken");
const savedUser = JSON.parse(localStorage.getItem("aurivaUser") || "{}");

const reelsContainer = document.getElementById("reelsContainer");
const uploadModal = document.getElementById("reelUploadModal");
const uploadForm = document.getElementById("reelUploadForm");

const reelCommentsModal = document.getElementById("reelCommentsModal");
const reelCommentsList = document.getElementById("reelCommentsList");
const reelCommentForm = document.getElementById("reelCommentForm");
const reelCommentInput = document.getElementById("reelCommentInput");

let reels = [];
let observer = null;

// Saved Reel ID cache
let savedReelIds = new Set();

let hasMoreOlder = true;
let isLoadingOlder = false;
let isRefreshing = false;

let oldestCursor = null;
let latestCursor = null;

let activeCommentReelId = null;
let touchStartY = 0;
let touchStartX = 0;

let resizeFrame = null;
let wheelLocked = false;

// Follow status cache
const followStatusCache = new Map();
const followRequestInProgress = new Set();

const PAGE_SIZE = 5;

if (!token) {
    window.location.href = "index.html";
}


// ==========================================
// API REQUEST
// ==========================================

async function apiRequest(endpoint, options = {}) {

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(options.headers || {})
        }
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}


// ==========================================
// HELPERS
// ==========================================

function escapeHTML(value = "") {

    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}


function getCurrentUserId() {

    return String(
        savedUser._id ||
        savedUser.id ||
        savedUser.user?._id ||
        ""
    );
}


function getAvatar(user, className = "reel-user-avatar") {

    const picture = user?.profilePicture;

    if (picture) {

        const imageURL = picture.startsWith("http")
            ? picture
            : `${SERVER_URL}${picture}`;

        return `
            <img
                src="${escapeHTML(imageURL)}"
                class="${className}"
                alt="Profile">
        `;
    }

    const initial = (
        user?.name ||
        user?.username ||
        "U"
    ).charAt(0).toUpperCase();

    return `
        <div class="${className}"
            style="display:grid;place-items:center;background:#333;color:#d6b875">
            ${escapeHTML(initial)}
        </div>
    `;
}


// ==========================================
// USER PROFILE LINK
// ==========================================

function getPublicProfileURL(userId) {

    return `public-profile.html?id=${encodeURIComponent(userId)}`;
}


// ==========================================
// LOAD FOLLOW STATUS
// ==========================================

async function loadFollowStatus(userId) {

    userId = String(userId || "");

    if (!userId || userId === getCurrentUserId()) {
        return false;
    }

    if (followStatusCache.has(userId)) {
        return followStatusCache.get(userId);
    }

    try {

        const data = await apiRequest(`/users/${userId}`);

        const isFollowing = Boolean(data.user?.isFollowing);

        followStatusCache.set(userId, isFollowing);

        updateFollowButtons(userId, isFollowing);

        return isFollowing;

    } catch (error) {

        console.error("Follow Status Error:", error);

        return false;
    }
}


// ==========================================
// UPDATE FOLLOW BUTTONS
// ==========================================

function updateFollowButtons(userId, isFollowing) {

    document.querySelectorAll(
        `.reel-follow-btn[data-user-id="${userId}"]`
    ).forEach(button => {

        button.textContent = isFollowing ? "Following" : "Follow";

        button.classList.toggle("following", isFollowing);

        button.disabled = false;
    });
}


// ==========================================
// FOLLOW / UNFOLLOW USER
// ==========================================

async function toggleFollowUser(userId, button) {

    userId = String(userId || "");

    if (
        !userId ||
        userId === getCurrentUserId() ||
        followRequestInProgress.has(userId)
    ) {
        return;
    }

    followRequestInProgress.add(userId);

    const previousState = followStatusCache.get(userId) || false;

    button.disabled = true;
    button.textContent = "Please wait...";

    try {

        const data = await apiRequest(
            `/users/${userId}/follow`,
            { method: "PUT" }
        );

        const isFollowing = Boolean(data.isFollowing);

        followStatusCache.set(userId, isFollowing);

        updateFollowButtons(userId, isFollowing);

    } catch (error) {

        console.error("Follow Error:", error);

        followStatusCache.set(userId, previousState);

        updateFollowButtons(userId, previousState);

        alert(error.message);

    } finally {

        followRequestInProgress.delete(userId);

        document.querySelectorAll(
            `.reel-follow-btn[data-user-id="${userId}"]`
        ).forEach(item => {
            item.disabled = false;
        });
    }
}


// ==========================================
// VIDEO ORIENTATION DETECTION
// ==========================================

function updateReelVideoLayout(video) {

    const card = video.closest(".reel-card");

    if (!card || !video.videoWidth || !video.videoHeight) {
        return;
    }

    const isLandscape = video.videoWidth > video.videoHeight;

    card.classList.toggle("is-landscape", isLandscape);
    card.classList.toggle("is-portrait", !isLandscape);

    if (!isLandscape) {
        card.style.removeProperty("--landscape-info-top");
        return;
    }

    const cardWidth = card.clientWidth;
    const cardHeight = card.clientHeight;

    const aspectRatio = video.videoWidth / video.videoHeight;

    const renderedWidth = Math.min(
        cardWidth,
        cardHeight * aspectRatio
    );

    const renderedHeight = renderedWidth / aspectRatio;

    const videoBottom = (
        cardHeight + renderedHeight
    ) / 2;

    const captionTop = Math.min(
        videoBottom + 12,
        cardHeight - 175
    );

    card.style.setProperty(
        "--landscape-info-top",
        `${Math.max(0, captionTop)}px`
    );
}


// ==========================================
// UPDATE ALL VIDEO LAYOUTS
// ==========================================

function updateAllReelVideoLayouts() {

    document.querySelectorAll(
        "#reelsContainer .reel-video"
    ).forEach(video => {

        if (video.readyState >= 1) {
            updateReelVideoLayout(video);
        }
    });
}


// ==========================================
// FEED STATUS
// ==========================================

function showFeedStatus(message, loading = false) {

    let status = document.getElementById("reelFeedStatus");

    if (!status) {

        status = document.createElement("div");

        status.id = "reelFeedStatus";
        status.className = "reel-feed-status";

        reelsContainer.appendChild(status);
    }

    status.innerHTML = `
        ${loading ? '<span class="reel-loader"></span>' : ""}
        <span>${escapeHTML(message)}</span>
    `;

    status.classList.add("visible");
}


function hideFeedStatus() {

    const status = document.getElementById("reelFeedStatus");

    if (status) {
        status.classList.remove("visible");
    }
}


// ==========================================
// UPDATE PAGINATION CURSORS
// ==========================================

function updateCursors() {

    if (!reels.length) {
        oldestCursor = null;
        latestCursor = null;
        return;
    }

    latestCursor = reels[0]._id;
    oldestCursor = reels[reels.length - 1]._id;
}


// ==========================================
// SAVED REELS — LOAD / SAVE / UNSAVE
// ==========================================

async function loadSavedReelIds() {

    try {

        const result = await apiRequest("/bookmarks/reels");

        const bookmarks = Array.isArray(result.bookmarks)
            ? result.bookmarks
            : [];

        savedReelIds = new Set(
            bookmarks
                .filter(item => item && item.reel && item.reel._id)
                .map(item => String(item.reel._id))
        );

    } catch (error) {

        console.error("Load Saved Reel IDs Error:", error);

        savedReelIds = new Set();
    }
}


async function toggleReelBookmark(reelId, button) {

    if (!reelId || !button || button.disabled) return;

    const reelKey = String(reelId);
    const wasSaved = savedReelIds.has(reelKey);

    button.disabled = true;

    try {

        if (wasSaved) {

            await apiRequest(
                `/bookmarks/reels/${encodeURIComponent(reelKey)}`,
                { method: "DELETE" }
            );

            savedReelIds.delete(reelKey);

            button.classList.remove("saved");
            button.setAttribute("aria-pressed", "false");
            button.setAttribute("aria-label", "Save reel");

            button.innerHTML = `
                <span class="action-icon">♧</span>
                <span class="bookmark-label">Save</span>
            `;

            showFeedStatus("Reel removed from Saved.");

        } else {

            await apiRequest(
                `/bookmarks/reels/${encodeURIComponent(reelKey)}`,
                { method: "POST" }
            );

            savedReelIds.add(reelKey);

            button.classList.add("saved");
            button.setAttribute("aria-pressed", "true");
            button.setAttribute("aria-label", "Unsave reel");

            button.innerHTML = `
                <span class="action-icon">🔖</span>
                <span class="bookmark-label">Saved</span>
            `;

            showFeedStatus("Reel saved to your profile!");
        }

        window.setTimeout(hideFeedStatus, 1800);

    } catch (error) {

        console.error("Toggle Reel Bookmark Error:", error);

        showFeedStatus(error.message || "Unable to update saved reel.");

        window.setTimeout(hideFeedStatus, 2500);

    } finally {

        button.disabled = false;
    }
}


// ==========================================
// INITIAL LOAD
// ==========================================

async function loadReels() {

    try {

        await loadSavedReelIds();

        showFeedStatus("Loading Reels...", true);

        const data = await apiRequest(`/reels?limit=${PAGE_SIZE}`);

        reels = data.reels || [];

        hasMoreOlder = Boolean(data.hasMore);

        updateCursors();

        renderReels();

        if (!reels.length) {
            showFeedStatus("No Reels yet. Upload the first Reel!");
        } else {
            hideFeedStatus();
        }

    } catch (error) {

        console.error("Load Reels Error:", error);

        showFeedStatus(error.message);
    }
}
// ==========================================
// LOAD OLDER REELS
// ==========================================

async function loadOlderReels() {

    if (
        isLoadingOlder ||
        !hasMoreOlder ||
        !oldestCursor
    ) {
        return;
    }

    isLoadingOlder = true;

    const previousScrollTop = reelsContainer.scrollTop;
    const previousScrollHeight = reelsContainer.scrollHeight;

    showFeedStatus("Loading more Reels...", true);

    try {

        const data = await apiRequest(
            `/reels?limit=${PAGE_SIZE}&before=${encodeURIComponent(oldestCursor)}`
        );

        const newReels = data.reels || [];

        hasMoreOlder = Boolean(data.hasMore);

        if (newReels.length) {

            const existingIds = new Set(
                reels.map(reel => String(reel._id))
            );

            const uniqueReels = newReels.filter(
                reel => !existingIds.has(String(reel._id))
            );

            if (uniqueReels.length) {

                reels = [...reels, ...uniqueReels];

                updateCursors();

                renderReels();

                const newScrollHeight = reelsContainer.scrollHeight;

                reelsContainer.scrollTop =
                    previousScrollTop +
                    (newScrollHeight - previousScrollHeight);
            }
        }

        if (!hasMoreOlder) {
            showFeedStatus("You're all caught up!");
        } else {
            hideFeedStatus();
        }

    } catch (error) {

        console.error("Older Reels Error:", error);

        showFeedStatus("Unable to load more Reels.");

    } finally {

        isLoadingOlder = false;
    }
}


// ==========================================
// REFRESH NEW REELS
// ==========================================

async function refreshNewReels() {

    if (isRefreshing) return;

    isRefreshing = true;

    showFeedStatus("Checking for new Reels...", true);

    try {

        const endpoint = latestCursor
            ? `/reels?limit=${PAGE_SIZE}&after=${encodeURIComponent(latestCursor)}`
            : `/reels?limit=${PAGE_SIZE}`;

        const data = await apiRequest(endpoint);

        const newReels = data.reels || [];

        if (!newReels.length) {

            showFeedStatus("You're all caught up!");

            return;
        }

        const existingIds = new Set(
            reels.map(reel => String(reel._id))
        );

        const uniqueReels = newReels.filter(
            reel => !existingIds.has(String(reel._id))
        );

        if (!uniqueReels.length) {

            showFeedStatus("You're all caught up!");

            return;
        }

        reels = [...uniqueReels, ...reels];

        updateCursors();

        renderReels();

        reelsContainer.scrollTo({
            top: 0,
            behavior: "instant"
        });

        showFeedStatus(`${uniqueReels.length} new Reel(s) loaded`);

        setTimeout(hideFeedStatus, 1800);

    } catch (error) {

        console.error("Refresh Reels Error:", error);

        showFeedStatus("Unable to refresh Reels.");

    } finally {

        isRefreshing = false;
    }
}


// ==========================================
// RENDER REELS
// ==========================================

function renderReels() {

    if (!reels.length) {

        reelsContainer.innerHTML = `
            <div class="reels-empty">
                <h3>No Reels Yet</h3>
                <p>Be the first to create a Reel on AURIVA.</p>
            </div>
        `;

        return;
    }

    const oldStatus = document.getElementById("reelFeedStatus");

    if (oldStatus) oldStatus.remove();

    reelsContainer.innerHTML = reels.map(reel => {

        const user = reel.user || {};

        const userId = String(user._id || user.id || "");

        const videoURL = reel.video.startsWith("http")
            ? reel.video
            : `${SERVER_URL}${reel.video}`;

        const isLiked = reel.likes?.some(
            id => String(id?._id || id) === getCurrentUserId()
        );

        const isOwnReel = userId === getCurrentUserId();

        const isSaved = savedReelIds.has(String(reel._id));

        return `
            <article class="reel-card" data-reel-id="${reel._id}">

                <video
                    class="reel-video"
                    src="${escapeHTML(videoURL)}"
                    loop
                    muted
                    playsinline
                    preload="metadata">
                </video>

                <div class="reel-video-shade"></div>

                <!-- USER INFO AND CAPTION -->
                <div class="reel-bottom-info">

                    <div class="reel-user-info">

                        <a
                            href="${getPublicProfileURL(userId)}"
                            class="reel-profile-link reel-avatar-link"
                            aria-label="Open profile">

                            ${getAvatar(user)}

                        </a>

                        <div class="reel-user-details">

                            <div class="reel-user-heading">

                                <a
                                    href="${getPublicProfileURL(userId)}"
                                    class="reel-profile-link reel-username">

                                    @${escapeHTML(user.username || "user")}

                                </a>

                                ${!isOwnReel ? `
                                    <button
                                        type="button"
                                        class="reel-follow-btn"
                                        data-action="follow"
                                        data-user-id="${escapeHTML(userId)}"
                                        disabled>
                                        ...
                                    </button>
                                ` : ""}

                            </div>

                            <div class="reel-caption">

                                <p class="reel-caption-text">

                                    <span class="reel-caption-content">${escapeHTML(reel.caption || "")}</span>

                                    <button
                                        type="button"
                                        class="reel-caption-toggle"
                                        data-action="toggle-caption"
                                        data-reel-id="${reel._id}"
                                        aria-expanded="false"
                                        hidden>
                                        More...
                                    </button>

                                </p>

                            </div>

                        </div>

                    </div>

                </div>

                <!-- REEL ACTIONS -->
                <div class="reel-actions">

                    <button
                        class="reel-action ${isLiked ? "liked" : ""}"
                        data-action="like"
                        data-reel-id="${reel._id}">

                        <span class="action-icon">
                            ${isLiked ? "♥" : "♡"}
                        </span>

                        <span class="like-count">
                            ${reel.likes?.length || 0}
                        </span>

                    </button>

                    <button
                        class="reel-action"
                        data-action="comments"
                        data-reel-id="${reel._id}">

                        <span class="action-icon">▢</span>

                        <span class="comment-count">
                            ${reel.comments?.length || 0}
                        </span>

                    </button>

                    <!-- SAVE / UNSAVE REEL -->
                    <button
                        type="button"
                        class="reel-action reel-bookmark-btn ${isSaved ? "saved" : ""}"
                        data-action="bookmark"
                        data-reel-id="${escapeHTML(reel._id)}"
                        aria-label="${isSaved ? "Unsave reel" : "Save reel"}"
                        aria-pressed="${isSaved ? "true" : "false"}">

                        <span class="action-icon">${isSaved ? "🔖" : "♧"}</span>
                        <span class="bookmark-label">${isSaved ? "Saved" : "Save"}</span>

                    </button>

                    <button
                        class="reel-action"
                        data-action="share"
                        data-reel-id="${reel._id}">

                        <span class="action-icon">➤</span>
                        <span>Share</span>

                    </button>

                    <div class="reel-action">
                        <span class="action-icon">◉</span>
                        <span>${reel.views || 0}</span>
                    </div>

                    ${isOwnReel ? `
                        <button
                            class="reel-action reel-delete-btn"
                            data-action="delete"
                            data-reel-id="${reel._id}">

                            <span class="action-icon">⌫</span>
                            <span>Delete</span>

                        </button>
                    ` : ""}

                </div>

            </article>
        `;

    }).join("");

    initializeVideoObserver();

    requestAnimationFrame(() => {

        updateAllReelVideoLayouts();

        initializeCaptionToggle();

        // Load follow status for each unique reel author
        const userIds = [
            ...new Set(
                reels
                    .map(reel => String(reel.user?._id || reel.user?.id || ""))
                    .filter(id => id && id !== getCurrentUserId())
            )
        ];

        userIds.forEach(userId => {
            loadFollowStatus(userId);
        });
    });

    const status = document.createElement("div");

    status.id = "reelFeedStatus";
    status.className = "reel-feed-status";

    reelsContainer.appendChild(status);
}


// ==========================================
// CAPTION MORE / LESS
// ==========================================

function initializeCaptionToggle() {

    const isMobile = window.matchMedia("(max-width: 768px)").matches;

    document.querySelectorAll(
        "#reelsContainer .reel-card"
    ).forEach(card => {

        const content = card.querySelector(".reel-caption-content");
        const toggle = card.querySelector(".reel-caption-toggle");
        const captionText = card.querySelector(".reel-caption-text");

        if (!content || !toggle || !captionText) return;

        content.classList.remove("expanded");
        captionText.classList.remove("expanded");

        toggle.textContent = "More...";
        toggle.setAttribute("aria-expanded", "false");

        if (isMobile) {

            const measure = content.cloneNode(true);

            measure.style.cssText = `
                position: fixed;
                left: -9999px;
                top: 0;
                display: inline-block;
                width: max-content;
                max-width: none;
                white-space: nowrap;
                overflow: visible;
                visibility: hidden;
            `;

            document.body.appendChild(measure);

            const fullWidth = measure.getBoundingClientRect().width;

            measure.remove();

            const availableWidth =
                content.parentElement.getBoundingClientRect().width -
                toggle.getBoundingClientRect().width - 5;

            toggle.hidden = !(fullWidth > availableWidth + 2);

            return;
        }

        const originalStyle = content.getAttribute("style");

        content.style.display = "block";
        content.style.webkitLineClamp = "unset";
        content.style.overflow = "visible";
        content.style.height = "auto";
        content.style.maxHeight = "none";

        const fullHeight = content.getBoundingClientRect().height;

        const captionStyle = getComputedStyle(captionText);
        const fontSize = parseFloat(captionStyle.fontSize) || 14;

        const lineHeight =
            captionStyle.lineHeight === "normal"
                ? fontSize * 1.5
                : parseFloat(captionStyle.lineHeight) || fontSize * 1.5;

        if (originalStyle === null) {
            content.removeAttribute("style");
        } else {
            content.setAttribute("style", originalStyle);
        }

        toggle.hidden = !(fullHeight > (lineHeight * 2) + 2);
    });
}
// ==========================================
// AUTOPLAY / PAUSE VISIBLE REEL
// ==========================================

function initializeVideoObserver() {

    if (observer) {
        observer.disconnect();
    }

    observer = new IntersectionObserver(entries => {

        entries.forEach(entry => {

            const video = entry.target;

            if (entry.isIntersecting && entry.intersectionRatio >= 0.7) {

                document.querySelectorAll(".reel-video").forEach(other => {

                    if (other !== video) {
                        other.pause();
                    }
                });

                video.play().catch(() => { });

            } else {

                video.pause();
            }
        });

    }, {
        threshold: [0.2, 0.7, 0.9]
    });

    document.querySelectorAll(
        "#reelsContainer .reel-video"
    ).forEach(video => {

        observer.observe(video);

        if (video.readyState >= 1) {

            updateReelVideoLayout(video);

        } else {

            video.addEventListener(
                "loadedmetadata",
                () => updateReelVideoLayout(video),
                { once: true }
            );
        }
    });
}


// ==========================================
// RECALCULATE VIDEO ON WINDOW RESIZE
// ==========================================

window.addEventListener("resize", () => {

    if (resizeFrame) {
        cancelAnimationFrame(resizeFrame);
    }

    resizeFrame = requestAnimationFrame(() => {

        updateAllReelVideoLayouts();

        initializeCaptionToggle();

        resizeFrame = null;
    });
});


// ==========================================
// AUTO LOAD OLDER REELS AT BOTTOM
// ==========================================

reelsContainer.addEventListener("scroll", () => {

    const remaining =
        reelsContainer.scrollHeight -
        reelsContainer.scrollTop -
        reelsContainer.clientHeight;

    if (remaining < 350) {
        loadOlderReels();
    }

}, { passive: true });


// ==========================================
// PULL DOWN TO REFRESH
// ==========================================

reelsContainer.addEventListener("touchstart", event => {

    if (!event.touches.length) return;

    touchStartY = event.touches[0].clientY;
    touchStartX = event.touches[0].clientX;

}, { passive: true });


reelsContainer.addEventListener("touchend", event => {

    if (!event.changedTouches.length) return;

    const endY = event.changedTouches[0].clientY;
    const endX = event.changedTouches[0].clientX;

    const deltaY = endY - touchStartY;
    const deltaX = endX - touchStartX;

    const isVerticalSwipe = Math.abs(deltaY) > Math.abs(deltaX);

    if (
        isVerticalSwipe &&
        deltaY > 90 &&
        reelsContainer.scrollTop <= 5
    ) {
        refreshNewReels();
    }

}, { passive: true });


// ==========================================
// MOUSE WHEEL SUPPORT
// ==========================================

reelsContainer.addEventListener("wheel", event => {

    if (wheelLocked) return;

    if (Math.abs(event.deltaY) < 25) return;

    wheelLocked = true;

    const direction = event.deltaY > 0 ? 1 : -1;

    const nextPosition =
        reelsContainer.scrollTop +
        direction * reelsContainer.clientHeight;

    if (
        direction < 0 &&
        reelsContainer.scrollTop <= 5
    ) {

        refreshNewReels();

    } else {

        reelsContainer.scrollTo({
            top: Math.max(0, nextPosition),
            behavior: "smooth"
        });
    }

    setTimeout(() => {
        wheelLocked = false;
    }, 650);

}, { passive: true });


// ==========================================
// KEYBOARD NAVIGATION
// ==========================================

document.addEventListener("keydown", event => {

    if (
        event.target.matches("input, textarea") ||
        (reelCommentsModal && !reelCommentsModal.hidden)
    ) {
        return;
    }

    if (event.key === "ArrowDown") {

        event.preventDefault();

        reelsContainer.scrollBy({
            top: reelsContainer.clientHeight,
            behavior: "smooth"
        });
    }

    if (event.key === "ArrowUp") {

        event.preventDefault();

        if (reelsContainer.scrollTop <= 5) {

            refreshNewReels();

        } else {

            reelsContainer.scrollBy({
                top: -reelsContainer.clientHeight,
                behavior: "smooth"
            });
        }
    }
});


// ==========================================
// LIKE / UNLIKE REEL
// ==========================================

async function toggleReelLike(reelId, button) {

    try {

        button.disabled = true;

        const data = await apiRequest(
            `/reels/${reelId}/like`,
            { method: "PUT" }
        );

        const reel = reels.find(item => item._id === reelId);

        if (reel) {

            reel.likes = reel.likes || [];

            const currentUserId = getCurrentUserId();

            if (data.isLiked) {

                reel.likes.push(currentUserId);

            } else {

                reel.likes = reel.likes.filter(
                    id => String(id?._id || id) !== currentUserId
                );
            }
        }

        button.classList.toggle("liked", data.isLiked);

        button.querySelector(".action-icon").textContent =
            data.isLiked ? "♥" : "♡";

        button.querySelector(".like-count").textContent =
            data.likesCount;

    } catch (error) {

        alert(error.message);

    } finally {

        button.disabled = false;
    }
}


// ==========================================
// SHARE REEL
// ==========================================

async function shareReel(reelId) {

    const shareURL =
        `${window.location.origin}/reels.html?reel=${reelId}`;

    try {

        if (navigator.share) {

            await navigator.share({
                title: "AURIVA Reel",
                url: shareURL
            });

        } else if (navigator.clipboard) {

            await navigator.clipboard.writeText(shareURL);

            alert("Reel link copied!");

        } else {

            prompt("Copy this Reel link:", shareURL);
        }

    } catch (error) {

        if (error.name !== "AbortError") {
            console.error(error);
        }
    }
}


// ==========================================
// DELETE OWN REEL
// ==========================================

async function deleteReel(reelId) {

    if (!confirm("Are you sure you want to delete this Reel?")) {
        return;
    }

    try {

        await apiRequest(`/reels/${reelId}`, {
            method: "DELETE"
        });

        reels = reels.filter(reel => reel._id !== reelId);

        updateCursors();

        renderReels();

        alert("Reel deleted successfully!");

    } catch (error) {

        alert(error.message);
    }
}


// ==========================================
// UPLOAD MODAL
// ==========================================

document.getElementById("openReelUpload")
    .addEventListener("click", () => {
        uploadModal.hidden = false;
    });

document.getElementById("closeReelUpload")
    .addEventListener("click", () => {
        uploadModal.hidden = true;
        uploadForm.reset();
    });

uploadModal.addEventListener("click", event => {

    if (event.target === uploadModal) {
        uploadModal.hidden = true;
        uploadForm.reset();
    }
});


// ==========================================
// UPLOAD NEW REEL
// ==========================================

uploadForm.addEventListener("submit", async event => {

    event.preventDefault();

    const videoFile =
        document.getElementById("reelVideo").files[0];

    const caption =
        document.getElementById("reelCaption").value.trim();

    if (!videoFile) {
        alert("Please select a video.");
        return;
    }

    const allowedTypes = [
        "video/mp4",
        "video/webm",
        "video/quicktime"
    ];

    if (!allowedTypes.includes(videoFile.type)) {
        alert("Only MP4, WEBM and MOV videos are allowed.");
        return;
    }

    if (videoFile.size > 100 * 1024 * 1024) {
        alert("Video size cannot exceed 100 MB.");
        return;
    }

    const formData = new FormData();

    formData.append("video", videoFile);
    formData.append("caption", caption);

    const submitButton = uploadForm.querySelector(
        'button[type="submit"]'
    );

    try {

        submitButton.disabled = true;
        submitButton.textContent = "Uploading...";

        await apiRequest("/reels", {
            method: "POST",
            body: formData
        });

        uploadModal.hidden = true;
        uploadForm.reset();

        reels = [];
        oldestCursor = null;
        latestCursor = null;
        hasMoreOlder = true;

        await loadReels();

        reelsContainer.scrollTo({
            top: 0,
            behavior: "instant"
        });

        alert("Reel uploaded successfully!");

    } catch (error) {

        alert(error.message);

    } finally {

        submitButton.disabled = false;
        submitButton.textContent = "Upload Reel";
    }
});
// ==========================================
// FETCH SINGLE REEL DETAILS
// ==========================================

async function fetchReelDetails(reelId) {

    const data = await apiRequest(`/reels/${reelId}`);

    if (!data.reel) {
        throw new Error("Reel not found.");
    }

    const index = reels.findIndex(
        reel => reel._id === reelId
    );

    if (index !== -1) {
        reels[index] = data.reel;
    }

    return data.reel;
}


// ==========================================
// RENDER COMMENTS
// ==========================================

function renderReelComments(comments = []) {

    if (!comments.length) {

        reelCommentsList.innerHTML = `
            <div class="comments-empty">
                <h3>No comments yet</h3>
                <p>Be the first to comment on this Reel.</p>
            </div>
        `;

        return;
    }

    reelCommentsList.innerHTML = comments.map(comment => {

        const user = comment.user || {};
        const replies = comment.replies || [];

        return `
            <div class="reel-comment-item"
                data-comment-id="${comment._id}">

                <div class="reel-comment-main">

                    ${getAvatar(user, "reel-comment-avatar")}

                    <div class="reel-comment-body">

                        <div class="reel-comment-text">
                            <strong>@${escapeHTML(user.username || "user")}</strong>
                            <span>${escapeHTML(comment.text)}</span>
                        </div>

                        <div class="reel-comment-controls">

                            <button
                                type="button"
                                data-action="toggle-reply-form"
                                data-comment-id="${comment._id}">
                                Reply
                            </button>

                            ${replies.length ? `
                                <button
                                    type="button"
                                    data-action="toggle-replies"
                                    data-comment-id="${comment._id}">
                                    View ${replies.length}
                                    ${replies.length === 1 ? "reply" : "replies"}
                                </button>
                            ` : ""}

                        </div>

                        <form
                            class="reel-reply-form"
                            data-reply-form="${comment._id}"
                            hidden>

                            <input
                                type="text"
                                name="replyText"
                                placeholder="Write a reply..."
                                maxlength="1000"
                                required>

                            <button type="submit">Reply</button>

                        </form>

                        <div
                            class="reel-replies-list"
                            data-replies-list="${comment._id}"
                            hidden>

                            ${replies.map(reply => {

                                const replyUser = reply.user || {};

                                return `
                                    <div class="reel-reply-item">

                                        ${getAvatar(
                                            replyUser,
                                            "reel-reply-avatar"
                                        )}

                                        <div class="reel-reply-body">
                                            <strong>
                                                @${escapeHTML(replyUser.username || "user")}
                                            </strong>
                                            <p>${escapeHTML(reply.text)}</p>
                                        </div>

                                    </div>
                                `;

                            }).join("")}

                        </div>

                    </div>

                </div>

            </div>
        `;

    }).join("");
}


// ==========================================
// OPEN COMMENTS
// ==========================================

async function openReelComments(reelId) {

    activeCommentReelId = reelId;

    reelCommentsModal.hidden = false;

    reelCommentsList.innerHTML = `
        <div class="comments-loading">Loading comments...</div>
    `;

    try {

        const reel = await fetchReelDetails(reelId);

        if (activeCommentReelId !== reelId) return;

        renderReelComments(reel.comments || []);

    } catch (error) {

        console.error(error);

        reelCommentsList.innerHTML = `
            <div class="comments-empty">
                <p>${escapeHTML(error.message)}</p>
            </div>
        `;
    }
}


// ==========================================
// CLOSE COMMENTS
// ==========================================

function closeReelComments() {

    reelCommentsModal.hidden = true;
    activeCommentReelId = null;

    reelCommentForm.reset();
}


document.getElementById("closeReelComments")
    .addEventListener("click", closeReelComments);


reelCommentsModal.addEventListener("click", event => {

    if (event.target.classList.contains("reel-comments-overlay")) {
        closeReelComments();
    }
});


// ==========================================
// ADD COMMENT
// ==========================================

reelCommentForm.addEventListener("submit", async event => {

    event.preventDefault();

    const reelId = activeCommentReelId;
    const text = reelCommentInput.value.trim();

    if (!reelId || !text) return;

    const submitButton = reelCommentForm.querySelector(
        'button[type="submit"]'
    );

    try {

        submitButton.disabled = true;
        submitButton.textContent = "Posting...";

        await apiRequest(`/reels/${reelId}/comments`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ text })
        });

        reelCommentForm.reset();

        const reel = await fetchReelDetails(reelId);

        if (activeCommentReelId === reelId) {
            renderReelComments(reel.comments || []);
        }

        updateReelCommentCount(
            reelId,
            reel.comments?.length || 0
        );

    } catch (error) {

        alert(error.message);

    } finally {

        submitButton.disabled = false;
        submitButton.textContent = "Post";
    }
});


// ==========================================
// UPDATE COMMENT COUNT
// ==========================================

function updateReelCommentCount(reelId, count) {

    const button = reelsContainer.querySelector(
        `[data-action="comments"][data-reel-id="${reelId}"]`
    );

    if (!button) return;

    const countElement = button.querySelector(".comment-count");

    if (countElement) {
        countElement.textContent = count;
    }
}


// ==========================================
// COMMENT BUTTON ACTIONS
// ==========================================

reelCommentsList.addEventListener("click", event => {

    const button = event.target.closest("[data-action]");

    if (!button) return;

    const commentId = button.dataset.commentId;
    const action = button.dataset.action;

    if (action === "toggle-reply-form") {

        const form = reelCommentsList.querySelector(
            `[data-reply-form="${commentId}"]`
        );

        if (form) {

            form.hidden = !form.hidden;

            if (!form.hidden) {
                form.querySelector("input").focus();
            }
        }
    }

    if (action === "toggle-replies") {

        const list = reelCommentsList.querySelector(
            `[data-replies-list="${commentId}"]`
        );

        if (list) {

            list.hidden = !list.hidden;

            button.textContent = list.hidden
                ? `View ${list.children.length} ${list.children.length === 1 ? "reply" : "replies"}`
                : "Hide replies";
        }
    }
});


// ==========================================
// ADD REPLY
// ==========================================

reelCommentsList.addEventListener("submit", async event => {

    const form = event.target.closest("[data-reply-form]");

    if (!form) return;

    event.preventDefault();

    const reelId = activeCommentReelId;
    const commentId = form.dataset.replyForm;

    const input = form.querySelector('input[name="replyText"]');
    const text = input.value.trim();

    if (!reelId || !commentId || !text) return;

    const submitButton = form.querySelector(
        'button[type="submit"]'
    );

    try {

        submitButton.disabled = true;
        submitButton.textContent = "Sending...";

        await apiRequest(
            `/reels/${reelId}/comments/${commentId}/replies`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ text })
            }
        );

        const reel = await fetchReelDetails(reelId);

        if (activeCommentReelId === reelId) {

            renderReelComments(reel.comments || []);

            const repliesList = reelCommentsList.querySelector(
                `[data-replies-list="${commentId}"]`
            );

            if (repliesList) {
                repliesList.hidden = false;
            }
        }

    } catch (error) {

        alert(error.message);

    } finally {

        if (submitButton.isConnected) {
            submitButton.disabled = false;
            submitButton.textContent = "Reply";
        }
    }
});


// ==========================================
// REEL VIDEO — CLICK TO PLAY / PAUSE
// ==========================================

reelsContainer.addEventListener("click", event => {

    // Do not toggle video when clicking buttons or profile links
    if (
        event.target.closest("button") ||
        event.target.closest("a")
    ) {
        return;
    }

    const video = event.target.closest(".reel-video");

    if (!video) return;

    if (video.paused) {

        // Pause other videos first
        document.querySelectorAll(".reel-video").forEach(other => {
            if (other !== video) {
                other.pause();
            }
        });

        video.play().catch(error => {
            console.log("Video play error:", error);
        });

    } else {

        video.pause();
    }
});


// ==========================================
// REEL ACTION EVENTS
// ==========================================

reelsContainer.addEventListener("click", event => {

    const button = event.target.closest("[data-action]");

    if (!button) return;

    const action = button.dataset.action;

    // FOLLOW / UNFOLLOW
    if (action === "follow") {

        event.preventDefault();
        event.stopPropagation();

        toggleFollowUser(button.dataset.userId, button);

        return;
    }

    const reelId = button.dataset.reelId;

    // CAPTION MORE / LESS
    if (action === "toggle-caption") {

        const card = button.closest(".reel-card");

        const captionContent = card?.querySelector(
            ".reel-caption-content"
        );

        const captionText = card?.querySelector(
            ".reel-caption-text"
        );

        if (!captionContent || !captionText) return;

        const expanded = captionContent.classList.toggle("expanded");

        captionText.classList.toggle("expanded", expanded);

        button.textContent = expanded ? "Less" : "More...";

        button.setAttribute(
            "aria-expanded",
            String(expanded)
        );

        return;
    }

    // LIKE / UNLIKE
    if (action === "like") {
        toggleReelLike(reelId, button);
        return;
    }

    // SAVE / UNSAVE REEL
    if (action === "bookmark") {

        event.preventDefault();
        event.stopPropagation();

        toggleReelBookmark(reelId, button);

        return;
    }

    // SHARE
    if (action === "share") {
        shareReel(reelId);
        return;
    }

    // DELETE
    if (action === "delete") {
        deleteReel(reelId);
        return;
    }

    // COMMENTS
    if (action === "comments") {
        openReelComments(reelId);
        return;
    }
});


// ==========================================
// ESCAPE KEY
// ==========================================

document.addEventListener("keydown", event => {

    if (
        event.key === "Escape" &&
        reelCommentsModal &&
        !reelCommentsModal.hidden
    ) {
        closeReelComments();
    }
});


// ==========================================
// INITIALIZE FEED
// ==========================================

loadReels();