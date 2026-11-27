
const API_BASE_URL = "http://localhost:5000/api";
const SERVER_URL = "http://localhost:5000";

// ==========================================
// AUTHENTICATION
// ==========================================

const token = localStorage.getItem("aurivaToken");

if (!token) {
    window.location.href = "index.html";
}

// ==========================================
// DOM ELEMENTS
// ==========================================

const notificationList = document.getElementById("notificationList");
const notificationLoading = document.getElementById("notificationLoading");
const notificationError = document.getElementById("notificationError");
const notificationErrorText = document.getElementById("notificationErrorText");
const notificationEmpty = document.getElementById("notificationEmpty");

const unreadCountElement = document.getElementById("unreadCount");
const allCountElement = document.getElementById("allCount");
const unreadTabCountElement = document.getElementById("unreadTabCount");

const markAllReadButton = document.getElementById("markAllRead");
const retryButton = document.getElementById("retryNotifications");

const toastElement = document.getElementById("notificationToast");

const emptyTitle = document.getElementById("emptyNotificationTitle");
const emptyText = document.getElementById("emptyNotificationText");

// POST MODAL ELEMENTS

const postModal = document.getElementById("postModal");
const postModalBody = document.getElementById("postModalBody");
const closePostModalButton = document.getElementById("closePostModal");
const postModalOverlay = document.getElementById("postModalOverlay");

// ==========================================
// STATE
// ==========================================

let notifications = [];
let currentFilter = "all";
let unreadCount = 0;
let isLoading = false;

let activePostId = null;
let isOpeningPost = false;

// ==========================================
// API REQUEST
// ==========================================

async function apiRequest(endpoint, options = {}) {

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,

        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// ==========================================
// HELPERS
// ==========================================

function escapeHTML(value = "") {

    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function getImageURL(image) {

    if (!image) return "";

    if (
        image.startsWith("http://") ||
        image.startsWith("https://") ||
        image.startsWith("data:")
    ) {
        return image;
    }

    return `${SERVER_URL}/${image.replace(/^\/+/, "")}`;
}

function formatTime(dateValue) {

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    const now = new Date();
    const difference = Math.max(0, now - date);

    const minutes = Math.floor(difference / 60000);
    const hours = Math.floor(difference / 3600000);
    const days = Math.floor(difference / 86400000);

    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;

    return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: date.getFullYear() !== now.getFullYear()
            ? "numeric"
            : undefined
    });
}

function getPostDate(dateValue) {

    if (!dateValue) return "Date unavailable";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return "Date unavailable";
    }

    return date.toLocaleString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function showToast(message) {

    if (!toastElement) return;

    toastElement.textContent = message;
    toastElement.classList.add("show");

    setTimeout(() => {
        toastElement.classList.remove("show");
    }, 2500);
}

function getNotificationIcon(type) {

    const icons = {
        follow: "＋",
        follow_request: "♧",
        follow_accepted: "✓",
        like: "♥",
        comment: "✎",
        message: "✉"
    };

    return icons[type] || "✦";
}

function getDefaultMessage(type) {

    const messages = {
        follow: "started following you.",
        follow_request: "requested to follow you.",
        follow_accepted: "accepted your follow request.",
        like: "liked your post.",
        comment: "commented on your post.",
        message: "sent you a message."
    };

    return messages[type] || "interacted with you.";
}
// ==========================================
// GET RELATED POST ID
// ==========================================

function getRelatedPostId(notification) {

    const post = notification.post;

    if (post && typeof post === "object" && post._id) {
        return post._id;
    }

    if (typeof post === "string") {
        return post;
    }

    if (notification.postId) {
        return notification.postId;
    }

    if (notification.relatedPostId) {
        return notification.relatedPostId;
    }

    if (notification.relatedPost?._id) {
        return notification.relatedPost._id;
    }

    return null;
}

// ==========================================
// LOAD NOTIFICATIONS
// ==========================================

async function loadNotifications() {

    if (isLoading) return;

    isLoading = true;

    notificationLoading.classList.remove("hidden");
    notificationError.classList.add("hidden");
    notificationEmpty.classList.add("hidden");

    notificationList.innerHTML = "";

    try {

        const data = await apiRequest("/notifications");

        notifications = Array.isArray(data.notifications)
            ? data.notifications
            : [];

        unreadCount = Number(data.unreadCount) || 0;

        updateCounts();
        renderNotifications();

    } catch (error) {

        console.error("Notifications Error:", error);

        notificationErrorText.textContent = error.message;
        notificationError.classList.remove("hidden");

    } finally {

        notificationLoading.classList.add("hidden");
        isLoading = false;
    }
}

// ==========================================
// UPDATE COUNTS
// ==========================================

function updateCounts() {

    const total = notifications.length;

    unreadCount = notifications.filter(item => !item.isRead).length;

    unreadCountElement.textContent = unreadCount;
    allCountElement.textContent = total;
    unreadTabCountElement.textContent = unreadCount;

    markAllReadButton.disabled = unreadCount === 0;
}

// ==========================================
// FILTER NOTIFICATIONS
// ==========================================

function getFilteredNotifications() {

    if (currentFilter === "unread") {
        return notifications.filter(item => !item.isRead);
    }

    return notifications;
}

// ==========================================
// RENDER NOTIFICATIONS
// ==========================================

function renderNotifications() {

    const filteredNotifications = getFilteredNotifications();

    notificationList.innerHTML = "";

    if (filteredNotifications.length === 0) {

        notificationEmpty.classList.remove("hidden");

        if (currentFilter === "unread") {
            emptyTitle.textContent = "You're all caught up!";
            emptyText.textContent = "You don't have any unread notifications.";
        } else {
            emptyTitle.textContent = "No notifications yet";
            emptyText.textContent =
                "When someone interacts with you, you'll see it here.";
        }

        return;
    }

    notificationEmpty.classList.add("hidden");

    notificationList.innerHTML = filteredNotifications
        .map(createNotificationCard)
        .join("");
}

// ==========================================
// CREATE NOTIFICATION CARD
// ==========================================

function createNotificationCard(notification) {

    const sender = notification.sender || {};

    const senderName = sender.name || "AURIVA User";
    const username = sender.username || "";
    const profilePicture = getImageURL(sender.profilePicture);

    const type = notification.type || "";
    const icon = getNotificationIcon(type);

    const message = notification.message ||
        getDefaultMessage(type);

    const time = formatTime(notification.createdAt);

    const avatarHTML = profilePicture
        ? `<img
                class="notification-avatar"
                src="${escapeHTML(profilePicture)}"
                alt="${escapeHTML(senderName)}"
                onerror="this.style.display='none'"
           >`
        : `<div class="notification-avatar notification-avatar-placeholder">
                ${escapeHTML(senderName.charAt(0).toUpperCase())}
           </div>`;

    const canViewPost =
        ["like", "comment"].includes(type) &&
        Boolean(getRelatedPostId(notification));

    // FOLLOW REQUEST BUTTONS

    const senderId = sender._id || "";

    const isFollowRequest =
        type === "follow_request" && Boolean(senderId);

    return `
        <article
            class="notification-card ${notification.isRead ? "" : "unread"}"
            data-id="${escapeHTML(notification._id)}"
        >

            <div class="notification-avatar-wrap">

                ${avatarHTML}

                <span class="notification-type-icon">
                    ${icon}
                </span>

            </div>

            <div class="notification-info">

                <p class="notification-message">

                    <strong>${escapeHTML(senderName)}</strong>

                    ${escapeHTML(message)}

                </p>

                ${username
                    ? `<span class="notification-time">@${escapeHTML(username)} · ${escapeHTML(time)}</span>`
                    : `<span class="notification-time">${escapeHTML(time)}</span>`
                }

            </div>

            <div class="notification-actions">

                ${
                    isFollowRequest
                        ? `
                            <button
                                class="notification-action-btn accept-request-btn"
                                data-action="accept-request"
                                type="button"
                                data-user-id="${escapeHTML(senderId)}"
                            >
                                Accept
                            </button>

                            <button
                                class="notification-action-btn reject-request-btn"
                                data-action="reject-request"
                                type="button"
                                data-user-id="${escapeHTML(senderId)}"
                            >
                                Reject
                            </button>
                        `
                        : ""
                }

                ${!notification.isRead && !isFollowRequest
                    ? `<button
                            class="notification-action-btn mark-read-btn"
                            data-action="read"
                            type="button"
                       >
                            Mark read
                       </button>`
                    : ""
                }

                ${canViewPost
                    ? `<button
                            class="notification-action-btn"
                            data-action="open-post"
                            type="button"
                       >
                            View
                       </button>`
                    : ""
                }

                <button
                    class="notification-action-btn delete-btn"
                    data-action="delete"
                    type="button"
                    title="Delete notification"
                >
                    ×
                </button>

                ${!notification.isRead
                    ? `<span class="notification-unread-dot"></span>`
                    : ""
                }

            </div>

        </article>
    `;
}

// ==========================================
// MARK SINGLE NOTIFICATION AS READ
// ==========================================

async function markAsRead(notificationId) {

    try {

        await apiRequest(
            `/notifications/${encodeURIComponent(notificationId)}/read`,
            {
                method: "PUT"
            }
        );

        const notification = notifications.find(
            item => String(item._id) === String(notificationId)
        );

        if (notification) {
            notification.isRead = true;
        }

        updateCounts();
        renderNotifications();

    } catch (error) {

        console.error("Mark Read Error:", error);
        showToast(error.message);
    }
}

// ==========================================
// MARK ALL AS READ
// ==========================================

async function markAllAsRead() {

    if (unreadCount === 0) return;

    markAllReadButton.disabled = true;

    try {

        await apiRequest("/notifications/read-all", {
            method: "PUT"
        });

        notifications.forEach(notification => {
            notification.isRead = true;
        });

        updateCounts();
        renderNotifications();

        showToast("All notifications marked as read.");

    } catch (error) {

        console.error("Mark All Read Error:", error);
        showToast(error.message);

    } finally {

        markAllReadButton.disabled = unreadCount === 0;
    }
}

// ==========================================
// DELETE NOTIFICATION
// ==========================================

async function deleteNotification(notificationId) {

    const confirmed = confirm(
        "Are you sure you want to delete this notification?"
    );

    if (!confirmed) return;

    try {

        await apiRequest(
            `/notifications/${encodeURIComponent(notificationId)}`,
            {
                method: "DELETE"
            }
        );

        notifications = notifications.filter(
            item => String(item._id) !== String(notificationId)
        );

        updateCounts();
        renderNotifications();

        showToast("Notification deleted.");

    } catch (error) {

        console.error("Delete Notification Error:", error);
        showToast(error.message);
    }
}

// ==========================================
// POST MODAL - USER AVATAR
// ==========================================

function getPostAvatarHTML(user, className = "post-comment-avatar") {

    const name = user?.name || user?.username || "A";
    const picture = user?.profilePicture;

    if (picture) {

        return `
            <div class="${className}">

                <img
                    src="${escapeHTML(getImageURL(picture))}"
                    alt="${escapeHTML(name)}"
                    onerror="this.style.display='none'; this.parentElement.textContent='${escapeHTML(name.charAt(0).toUpperCase())}'"
                >

            </div>
        `;
    }

    return `
        <div class="${className}">
            ${escapeHTML(name.charAt(0).toUpperCase())}
        </div>
    `;
}

// ==========================================
// POST MODAL - RENDER REPLIES
// ==========================================

function renderPostReplies(replies = []) {

    if (!Array.isArray(replies) || replies.length === 0) {
        return "";
    }

    return replies.map(reply => {

        const user = reply.user || {};

        const username = escapeHTML(
            user.username || user.name || "User"
        );

        return `
            <div class="post-reply-item">

                ${getPostAvatarHTML(user, "post-reply-avatar")}

                <div class="post-reply-content">

                    <strong>@${username}</strong>

                    <p>${escapeHTML(reply.text || "")}</p>

                    <small>
                        ${escapeHTML(getPostDate(reply.createdAt))}
                    </small>

                </div>

            </div>
        `;

    }).join("");
}

// ==========================================
// POST MODAL - RENDER COMMENTS
// ==========================================

function renderPostComments(comments = []) {

    if (!Array.isArray(comments) || comments.length === 0) {

        return `
            <p class="post-detail-date">
                No comments yet. Be the first to comment!
            </p>
        `;
    }

    return comments.map(comment => {

        const user = comment.user || {};

        const username = escapeHTML(
            user.username || user.name || "User"
        );

        const commentId = escapeHTML(comment._id || "");

        return `
            <div
                class="post-detail-comment"
                data-comment-id="${commentId}"
            >

                <div class="post-comment-main">

                    ${getPostAvatarHTML(user)}

                    <div class="post-comment-content">

                        <strong>@${username}</strong>

                        <p>${escapeHTML(comment.text || "")}</p>

                        <div class="post-comment-actions">

                            <small>
                                ${escapeHTML(getPostDate(comment.createdAt))}
                            </small>

                            <button
                                type="button"
                                class="post-reply-toggle"
                                data-comment-id="${commentId}"
                            >
                                Reply
                            </button>

                        </div>

                        <form
                            class="post-reply-form"
                            data-comment-id="${commentId}"
                            hidden
                        >

                            <input
                                type="text"
                                name="replyText"
                                placeholder="Write a reply..."
                                maxlength="500"
                                required
                            >

                            <button type="submit">Reply</button>

                        </form>

                    </div>

                </div>

                <div class="post-replies-list">

                    ${renderPostReplies(comment.replies || [])}

                </div>

            </div>
        `;

    }).join("");
}

// ==========================================
// FETCH POST BY ID
// ==========================================

async function fetchNotificationPost(postId) {

    const result = await apiRequest("/posts");

    const posts = Array.isArray(result.posts)
        ? result.posts
        : [];

    return posts.find(
        post => String(post._id) === String(postId)
    ) || null;
}

// ==========================================
// OPEN POST DETAILS MODAL
// ==========================================

async function openNotificationPostModal(post) {

    if (!post || !post._id) {
        showToast("This post is no longer available.");
        return;
    }

    activePostId = post._id;

    const likes = Array.isArray(post.likes)
        ? post.likes.length
        : 0;

    const comments = Array.isArray(post.comments)
        ? post.comments.length
        : 0;

    const image = post.image
        ? getImageURL(post.image)
        : "";

    const imageHTML = image
        ? `
            <img
                src="${escapeHTML(image)}"
                alt="Post image"
                class="post-detail-image"
            >
        `
        : "";

    postModalBody.innerHTML = `

        <div class="post-detail-content">

            ${imageHTML}

            <div class="post-detail-caption">
                ${escapeHTML(post.caption || "No caption added.")}
            </div>

            <div class="post-detail-meta">

                <span>♥ ${likes} Likes</span>

                <span>☁ ${comments} Comments</span>

            </div>

            <p class="post-detail-date">
                Posted on ${escapeHTML(getPostDate(post.createdAt))}
            </p>

            <div class="post-detail-likes">

                <h3>Liked By</h3>

                <div id="postLikesList">

                    <p class="post-detail-date">
                        Loading likes...
                    </p>

                </div>

            </div>

            <div class="post-detail-comments">

                <h3>Comments (${comments})</h3>

                <div id="postCommentsList">
                    ${renderPostComments(post.comments || [])}
                </div>

                <form
                    id="postCommentForm"
                    class="post-comment-form"
                >

                    <input
                        type="text"
                        name="commentText"
                        placeholder="Write a comment..."
                        maxlength="500"
                        required
                    >

                    <button type="submit">Comment</button>

                </form>

            </div>

        </div>

    `;

    postModal.hidden = false;

    document.body.style.overflow = "hidden";

    await loadNotificationPostLikes(post._id);
}

// ==========================================
// LOAD USERS WHO LIKED A POST
// ==========================================

async function loadNotificationPostLikes(postId) {

    const likesList = document.getElementById("postLikesList");

    if (!likesList) return;

    try {

        const result = await apiRequest(
            `/posts/${encodeURIComponent(postId)}/likes`
        );

        const users = result.users || [];

        if (!users.length) {

            likesList.innerHTML = `
                <p class="post-detail-date">No likes yet.</p>
            `;

            return;
        }

        likesList.innerHTML = users.map(user => {

            const name = escapeHTML(user.name || "AURIVA User");
            const username = escapeHTML(user.username || "username");

            return `
                <div class="post-liked-user">

                    ${getPostAvatarHTML(user, "post-liked-avatar")}

                    <div class="post-liked-info">

                        <strong>${name}</strong>

                        <p>@${username}</p>

                    </div>

                </div>
            `;

        }).join("");

    } catch (error) {

        likesList.innerHTML = `
            <p class="post-detail-date">
                ${escapeHTML(error.message)}
            </p>
        `;
    }
}

// ==========================================
// REFRESH POST AFTER COMMENT / REPLY
// ==========================================

async function refreshNotificationPost(postId) {

    const updatedPost = await fetchNotificationPost(postId);

    if (!updatedPost) {
        showToast("Post could not be refreshed.");
        return;
    }

    await openNotificationPostModal(updatedPost);
}

// ==========================================
// POST MODAL - REPLY BUTTON
// ==========================================

if (postModalBody) {

    postModalBody.addEventListener("click", event => {

        const replyButton = event.target.closest(".post-reply-toggle");

        if (!replyButton) return;

        const commentId = replyButton.dataset.commentId;

        const form = postModalBody.querySelector(
            `.post-reply-form[data-comment-id="${commentId}"]`
        );

        if (!form) return;

        form.hidden = !form.hidden;

        if (!form.hidden) {
            form.querySelector("input")?.focus();
        }
    });

}

// ==========================================
// POST MODAL - COMMENT AND REPLY
// ==========================================

if (postModalBody) {

    postModalBody.addEventListener("submit", async event => {

        const form = event.target;

        // ADD COMMENT

        if (form.id === "postCommentForm") {

            event.preventDefault();

            const input = form.querySelector('[name="commentText"]');
            const text = input.value.trim();

            if (!text || !activePostId) return;

            const postId = activePostId;

            const button = form.querySelector("button");

            button.disabled = true;
            button.textContent = "Posting...";

            try {

                await apiRequest(
                    `/posts/${encodeURIComponent(postId)}/comments`,
                    {
                        method: "POST",
                        body: JSON.stringify({ text })
                    }
                );

                await refreshNotificationPost(postId);

            } catch (error) {

                console.error("Comment Error:", error);

                showToast(error.message);

                button.disabled = false;
                button.textContent = "Comment";
            }

            return;
        }

        // ADD REPLY

        if (form.classList.contains("post-reply-form")) {

            event.preventDefault();

            const postId = activePostId;
            const commentId = form.dataset.commentId;

            const input = form.querySelector('[name="replyText"]');
            const text = input.value.trim();

            if (!text || !postId || !commentId) return;

            const button = form.querySelector("button");

            button.disabled = true;
            button.textContent = "Sending...";

            try {

                await apiRequest(
                    `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies`,
                    {
                        method: "POST",
                        body: JSON.stringify({ text })
                    }
                );

                await refreshNotificationPost(postId);

            } catch (error) {

                console.error("Reply Error:", error);

                showToast(error.message);

                button.disabled = false;
                button.textContent = "Reply";
            }
        }

    });

}

// ==========================================
// CLOSE POST MODAL
// ==========================================

function closeNotificationPostModal() {

    if (!postModal) return;

    postModal.hidden = true;

    postModalBody.innerHTML = "";

    activePostId = null;

    document.body.style.overflow = "";
}

closePostModalButton?.addEventListener(
    "click",
    closeNotificationPostModal
);

postModalOverlay?.addEventListener(
    "click",
    closeNotificationPostModal
);

document.addEventListener("keydown", event => {

    if (event.key === "Escape" && postModal && !postModal.hidden) {
        closeNotificationPostModal();
    }

});

// ==========================================
// OPEN RELATED POST - MODAL ONLY
// ==========================================

async function openRelatedPost(notificationId) {

    if (isOpeningPost) return;

    const notification = notifications.find(
        item => String(item._id) === String(notificationId)
    );

    if (!notification) {
        showToast("Notification not found.");
        return;
    }

    const postId = getRelatedPostId(notification);

    if (!postId) {

        console.log("Notification data:", notification);

        showToast("Post ID is missing from this notification.");

        return;
    }

    isOpeningPost = true;

    try {

        // MARK NOTIFICATION AS READ

        if (!notification.isRead) {

            try {

                await apiRequest(
                    `/notifications/${encodeURIComponent(notificationId)}/read`,
                    {
                        method: "PUT"
                    }
                );

                notification.isRead = true;

                updateCounts();
                renderNotifications();

            } catch (error) {

                console.error("Read Notification Error:", error);
            }
        }

        // FETCH POST

        const post = await fetchNotificationPost(postId);

        if (!post) {

            showToast("This post is no longer available.");

            console.log("Requested Post ID:", postId);

            return;
        }

        // OPEN MODAL ON CURRENT PAGE

        await openNotificationPostModal(post);

    } catch (error) {

        console.error("Open Post Error:", error);

        showToast(error.message);

    } finally {

        isOpeningPost = false;
    }
}

// ==========================================
// ACCEPT / REJECT FOLLOW REQUEST
// ==========================================

async function handleFollowRequest(userId, action, button) {

    if (!userId) {
        showToast("User information is missing.");
        return;
    }

    const card = button.closest(".notification-card");

    if (!card) return;

    const buttons = card.querySelectorAll("button");

    buttons.forEach(item => {
        item.disabled = true;
    });

    button.textContent = action === "accept-request"
        ? "Accepting..."
        : "Rejecting...";

    try {

        const endpoint = action === "accept-request"
            ? `/users/${encodeURIComponent(userId)}/accept-request`
            : `/users/${encodeURIComponent(userId)}/reject-request`;

        const result = await apiRequest(endpoint, {
            method: "PUT"
        });

        showToast(
            result.message ||
            (
                action === "accept-request"
                    ? "Follow request accepted!"
                    : "Follow request rejected."
            )
        );

        // Reload notifications because the backend removes
        // the follow_request notification after processing it.

        await loadNotifications();

    } catch (error) {

        console.error("Follow Request Error:", error);

        showToast(error.message);

        buttons.forEach(item => {
            item.disabled = false;
        });

        button.textContent = action === "accept-request"
            ? "Accept"
            : "Reject";
    }
}


// ==========================================
// NOTIFICATION ACTION EVENTS
// ==========================================

notificationList.addEventListener("click", async event => {

    const button = event.target.closest("[data-action]");

    if (!button) return;

    const card = button.closest(".notification-card");

    if (!card) return;

    const notificationId = card.dataset.id;
    const action = button.dataset.action;

    if (action === "read") {
        markAsRead(notificationId);
    }

    else if (action === "delete") {
        deleteNotification(notificationId);
    }

    else if (action === "open-post") {
        openRelatedPost(notificationId);
    }

    else if (
        action === "accept-request" ||
        action === "reject-request"
    ) {

        const userId = button.dataset.userId;

        await handleFollowRequest(
            userId,
            action,
            button
        );
    }

});
// ==========================================
// TAB FILTER EVENTS
// ==========================================

document.querySelectorAll(".notification-tab").forEach(tab => {

    tab.addEventListener("click", () => {

        document.querySelectorAll(".notification-tab").forEach(item => {
            item.classList.remove("active");
        });

        tab.classList.add("active");

        currentFilter = tab.dataset.filter;

        renderNotifications();
    });

});

// ==========================================
// BUTTON EVENTS
// ==========================================

markAllReadButton.addEventListener("click", markAllAsRead);

retryButton.addEventListener("click", loadNotifications);

// ==========================================
// INITIALIZE
// ==========================================

loadNotifications();
