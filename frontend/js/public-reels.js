
/* ==========================================
   AURIVA — PUBLIC USER REELS PAGE
========================================== */

(() => {
    "use strict";

    const API_BASE_URL = "http://localhost:5000/api";
    const SERVER_URL = "http://localhost:5000";

    const token = localStorage.getItem("aurivaToken");
    const params = new URLSearchParams(window.location.search);
    const profileUserId = params.get("id");

    const reelsContainer =
        document.getElementById("publicReelsContainer");

    const pageTitle =
        document.getElementById("reelsPageTitle");

    const backLink =
        document.getElementById("backToPublicProfile");

    let publicReels = [];
    let activeReelId = null;
    let reelModal = null;

    if (!token) {
        window.location.href = "index.html";
        return;
    }

    if (!profileUserId) {
        reelsContainer.innerHTML = `
            <p class="public-reels-message">
                Profile ID not found.
            </p>
        `;
        return;
    }

    backLink.href =
        `public-profile.html?id=${encodeURIComponent(profileUserId)}`;

    initializeReelsPage();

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

    function getUserId(user) {
        if (!user) return "";

        return String(
            typeof user === "object"
                ? user._id || user.id || ""
                : user
        );
    }

    function getCurrentUserId() {
        try {
            const user = JSON.parse(
                localStorage.getItem("aurivaUser") || "{}"
            );

            return String(user.id || user._id || "");
        } catch {
            return "";
        }
    }

    function getUserName(user) {
        return user?.username || user?.name || "User";
    }

    function formatDate(date) {
        if (!date) return "";

        const parsed = new Date(date);

        if (Number.isNaN(parsed.getTime())) return "";

        return parsed.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    function getAvatarHTML(user) {
        const name = user?.name || user?.username || "User";

        if (user?.profilePicture) {
            return `
                <img
                    src="${escapeHTML(getImageURL(user.profilePicture))}"
                    alt="${escapeHTML(name)}"
                    onerror="this.style.display='none'"
                >
            `;
        }

        return `
            <div class="avatar-placeholder">
                ${escapeHTML(name.charAt(0).toUpperCase())}
            </div>
        `;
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
        } catch {}

        if (!response.ok) {
            throw new Error(
                data.message || "Something went wrong."
            );
        }

        return data;
    }

    function findReel(reelId) {
        return publicReels.find(
            reel => String(reel._id) === String(reelId)
        );
    }

    /* ==========================================
       INITIALIZE
    ========================================== */

    async function initializeReelsPage() {
        try {
            const profileData = await apiRequest(
                `/users/${encodeURIComponent(profileUserId)}`
            );

            const user = profileData.user;

            if (user) {
                pageTitle.textContent =
                    `${user.name || "User"}'s Reels`;

                document.title =
                    `${user.name || "User"}'s Reels | AURIVA`;
            }

            await loadPublicReels();

        } catch (error) {
            console.error("Public Reels Error:", error);

            reelsContainer.innerHTML = `
                <p class="public-reels-message">
                    ${escapeHTML(error.message)}
                </p>
            `;
        }
    }

    /* ==========================================
       LOAD REELS
    ========================================== */

    async function loadPublicReels() {
        reelsContainer.innerHTML = `
            <p class="public-reels-message">
                Loading reels...
            </p>
        `;

        const data = await apiRequest(
            `/reels/user/${encodeURIComponent(profileUserId)}`
        );

        publicReels = Array.isArray(data.reels)
            ? data.reels
            : [];

        renderReels();
    }

    /* ==========================================
       RENDER REELS GRID
    ========================================== */

    function renderReels() {
        if (!publicReels.length) {
            reelsContainer.innerHTML = `
                <p class="public-reels-message">
                    This user has not shared any reels yet.
                </p>
            `;
            return;
        }

        reelsContainer.innerHTML = publicReels.map(reel => {
            const videoPath =
                reel.video || reel.videoUrl || reel.url || "";

            const likes = Array.isArray(reel.likes)
                ? reel.likes.length
                : Number(reel.likesCount || 0);

            const comments = Array.isArray(reel.comments)
                ? reel.comments.length
                : Number(reel.commentsCount || 0);

            return `
                <article
                    class="public-reel-card"
                    data-reel-id="${escapeHTML(reel._id)}">

                    <video
                        src="${escapeHTML(getImageURL(videoPath))}"
                        muted
                        playsinline
                        preload="metadata">
                    </video>

                    <div class="public-reel-card-overlay">

                        <p class="public-reel-card-caption">
                            ${escapeHTML(reel.caption || "")}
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
       VIDEO PREVIEW
    ========================================== */

    reelsContainer.addEventListener("mouseover", event => {
        const card = event.target.closest(".public-reel-card");
        if (!card) return;

        card.querySelector("video")?.play().catch(() => {});
    });

    reelsContainer.addEventListener("mouseout", event => {
        const card = event.target.closest(".public-reel-card");
        if (!card) return;

        const video = card.querySelector("video");

        if (video) {
            video.pause();

            try {
                video.currentTime = 0;
            } catch {}
        }
    });

    reelsContainer.addEventListener("click", event => {
        const card = event.target.closest(".public-reel-card");
        if (!card) return;

        openReel(card.dataset.reelId);
    });

    /* ==========================================
       CREATE REEL DETAIL MODAL
    ========================================== */

    function createReelModal() {
        if (reelModal) return;

        reelModal = document.createElement("div");
        reelModal.className = "reel-detail-modal";

        reelModal.innerHTML = `
            <div class="reel-detail-overlay"></div>

            <div class="reel-detail-content">

                <div class="reel-detail-video">
                    <video
                        id="reelDetailVideo"
                        controls
                        playsinline>
                    </video>
                </div>

                <div class="reel-detail-info">

                    <div class="reel-detail-header">
                        <div id="reelDetailCreator"></div>

                        <button
                            type="button"
                            class="reel-detail-close"
                            aria-label="Close">
                            &times;
                        </button>
                    </div>

                    <div
                        class="reel-detail-body"
                        id="reelDetailBody">
                        Loading...
                    </div>

                </div>

            </div>
        `;

        document.body.appendChild(reelModal);

        reelModal.querySelector(".reel-detail-overlay")
            .addEventListener("click", closeReelModal);

        reelModal.querySelector(".reel-detail-close")
            .addEventListener("click", closeReelModal);

        reelModal.addEventListener("click", handleModalClick);
        reelModal.addEventListener("submit", handleModalSubmit);
    }

    /* ==========================================
       OPEN REEL
    ========================================== */

    async function openReel(reelId) {
        createReelModal();

        activeReelId = String(reelId);

        reelModal.classList.add("show");
        document.body.style.overflow = "hidden";

        const body = reelModal.querySelector("#reelDetailBody");

        body.innerHTML = "<p>Loading reel details...</p>";

        try {
            const data = await apiRequest(
                `/reels/${encodeURIComponent(reelId)}`
            );

            if (!data.reel) {
                throw new Error("Reel not found.");
            }

            updateCachedReel(data.reel);
            renderReelDetails(data.reel);

        } catch (error) {
            body.innerHTML = `
                <p>${escapeHTML(error.message)}</p>
            `;
        }
    }

    function updateCachedReel(reel) {
        const index = publicReels.findIndex(
            item => String(item._id) === String(reel._id)
        );

        if (index !== -1) {
            publicReels[index] = reel;
        } else {
            publicReels.push(reel);
        }
    }

    /* ==========================================
       RENDER REEL DETAILS
    ========================================== */

    function renderReelDetails(reel) {
        const creator = reel.user || {};

        const video = reelModal.querySelector("#reelDetailVideo");

        const videoPath =
            reel.video || reel.videoUrl || reel.url || "";

        video.pause();
        video.src = getImageURL(videoPath);
        video.load();
        video.play().catch(() => {});

        reelModal.querySelector("#reelDetailCreator").innerHTML = `
            <div class="reel-detail-creator">

                ${getAvatarHTML(creator)}

                <div>
                    <strong>
                        ${escapeHTML(creator.name || "AURIVA User")}
                    </strong>

                    <small>
                        @${escapeHTML(creator.username || "user")}
                    </small>
                </div>

            </div>
        `;

        const likes = Array.isArray(reel.likes)
            ? reel.likes
            : [];

        const comments = Array.isArray(reel.comments)
            ? reel.comments
            : [];

        const isLiked = likes.some(
            like => getUserId(like) === getCurrentUserId()
        );

        const body = reelModal.querySelector("#reelDetailBody");

        body.innerHTML = `
            <p>
                ${escapeHTML(reel.caption || "No caption.")}
            </p>

            ${
                Array.isArray(reel.hashtags) && reel.hashtags.length
                    ? `<p>${reel.hashtags.map(tag =>
                        `#${escapeHTML(String(tag).replace(/^#/, ""))}`
                    ).join(" ")}</p>`
                    : ""
            }

            <div class="reel-detail-stats">
                <span>▶ ${Number(reel.views || 0)} Views</span>
                <span>♥ ${likes.length} Likes</span>
                <span>💬 ${comments.length} Comments</span>
            </div>

            <p>${escapeHTML(formatDate(reel.createdAt))}</p>

            <button
                type="button"
                class="reel-like-button ${isLiked ? "liked" : ""}"
                id="reelLikeButton"
                data-reel-id="${escapeHTML(reel._id)}">
                ${isLiked ? "♥ Liked" : "♡ Like"}
            </button>

            <h4>Liked By</h4>

            <div>
                ${
                    likes.length
                        ? likes.map(like => {
                            if (!like || typeof like !== "object") {
                                return "";
                            }

                            return `
                                <div class="reel-detail-creator">
                                    ${getAvatarHTML(like)}
                                    <span>
                                        ${escapeHTML(like.name || like.username || "User")}
                                    </span>
                                </div>
                            `;
                        }).join("")
                        : "<p>No likes yet.</p>"
                }
            </div>

            <h4>Comments</h4>

            <div id="reelCommentsList">
                ${renderComments(comments, reel._id)}
            </div>

            <form
                class="reel-detail-comment-form"
                id="reelCommentForm"
                data-reel-id="${escapeHTML(reel._id)}">

                <input
                    type="text"
                    name="comment"
                    maxlength="500"
                    placeholder="Write a comment..."
                    required>

                <button type="submit">Post</button>

            </form>
        `;
    }

    /* ==========================================
       RENDER COMMENTS AND REPLIES
    ========================================== */

    function renderComments(comments, reelId) {
        if (!comments.length) {
            return "<p>No comments yet. Be the first!</p>";
        }

        return comments.map(comment => {
            const replies = Array.isArray(comment.replies)
                ? comment.replies
                : [];

            return `
                <div class="reel-detail-comment">

                    ${getAvatarHTML(comment.user)}

                    <div class="reel-detail-comment-content">

                        <strong>
                            @${escapeHTML(getUserName(comment.user))}
                        </strong>

                        <p>${escapeHTML(comment.text)}</p>

                        <small>
                            ${escapeHTML(formatDate(comment.createdAt))}
                        </small>

                        <br>

                        <button
                            type="button"
                            class="reel-reply-toggle">
                            Reply
                        </button>

                        ${replies.map(reply => `
                            <div class="reel-detail-reply">
                                <strong>
                                    @${escapeHTML(getUserName(reply.user))}
                                </strong>

                                <p>${escapeHTML(reply.text)}</p>

                                <small>
                                    ${escapeHTML(formatDate(reply.createdAt))}
                                </small>
                            </div>
                        `).join("")}

                        <form
                            class="reel-detail-reply-form"
                            data-reel-id="${escapeHTML(reelId)}"
                            data-comment-id="${escapeHTML(comment._id)}"
                            hidden>

                            <input
                                type="text"
                                name="reply"
                                maxlength="500"
                                placeholder="Write a reply..."
                                required>

                            <button type="submit">Reply</button>

                        </form>

                    </div>

                </div>
            `;
        }).join("");
    }

    /* ==========================================
       REFRESH FROM USER REELS ENDPOINT
       This endpoint does not open the reel again.
    ========================================== */

    async function refreshReelDetails(reelId) {
        const data = await apiRequest(
            `/reels/user/${encodeURIComponent(profileUserId)}`
        );

        publicReels = Array.isArray(data.reels)
            ? data.reels
            : [];

        renderReels();

        const updatedReel = findReel(reelId);

        if (updatedReel && activeReelId === String(reelId)) {
            renderReelDetails(updatedReel);
        }
    }

    /* ==========================================
       MODAL CLICK EVENTS
    ========================================== */

    async function handleModalClick(event) {
        const replyButton =
            event.target.closest(".reel-reply-toggle");

        if (replyButton) {
            const commentContent =
                replyButton.closest(".reel-detail-comment-content");

            const form = commentContent?.querySelector(
                ".reel-detail-reply-form"
            );

            if (form) {
                form.hidden = !form.hidden;

                if (!form.hidden) {
                    form.querySelector("input")?.focus();
                }
            }

            return;
        }

        const likeButton =
            event.target.closest("#reelLikeButton");

        if (likeButton) {
            const reelId = likeButton.dataset.reelId;

            likeButton.disabled = true;

            try {
                await apiRequest(
                    `/reels/${encodeURIComponent(reelId)}/like`,
                    { method: "PUT" }
                );

                await refreshReelDetails(reelId);

            } catch (error) {
                alert(error.message);
            } finally {
                likeButton.disabled = false;
            }
        }
    }

    /* ==========================================
       COMMENT / REPLY SUBMIT
    ========================================== */

    async function handleModalSubmit(event) {
        const commentForm =
            event.target.closest("#reelCommentForm");

        if (commentForm) {
            event.preventDefault();

            const reelId = commentForm.dataset.reelId;

            const input = commentForm.querySelector(
                'input[name="comment"]'
            );

            const text = input.value.trim();

            if (!text) return;

            const button = commentForm.querySelector("button");
            button.disabled = true;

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

                await refreshReelDetails(reelId);

            } catch (error) {
                alert(error.message);
            } finally {
                button.disabled = false;
            }

            return;
        }

        const replyForm =
            event.target.closest(".reel-detail-reply-form");

        if (replyForm) {
            event.preventDefault();

            const reelId = replyForm.dataset.reelId;
            const commentId = replyForm.dataset.commentId;

            const input = replyForm.querySelector(
                'input[name="reply"]'
            );

            const text = input.value.trim();

            if (!text) return;

            const button = replyForm.querySelector("button");
            button.disabled = true;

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

                await refreshReelDetails(reelId);

            } catch (error) {
                alert(error.message);
            } finally {
                button.disabled = false;
            }
        }
    }

    /* ==========================================
       CLOSE MODAL
    ========================================== */

    function closeReelModal() {
        if (!reelModal) return;

        const video = reelModal.querySelector("#reelDetailVideo");

        if (video) {
            video.pause();
            video.removeAttribute("src");
            video.load();
        }

        reelModal.classList.remove("show");
        document.body.style.overflow = "";

        activeReelId = null;
    }

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeReelModal();
        }
    });

})();
