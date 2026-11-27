/* ==========================================
   AURIVA — MESSAGES
   Complete Messaging System

   Features:
   - Conversations
   - Text and image messages
   - Reply with quoted message
   - Maximum 3 pinned messages per conversation
   - Pinned message strip under chat header
   - Scroll to original pinned message + highlight
   - Copy / Forward messages
   - Delete for Me / Everyone
   - Pin / Unpin Chat
   - Block / Unblock / Report
   - Bulk Delete Conversations
   - Mobile Chat Back
========================================== */

const API_BASE_URL = "http://localhost:5000/api";
const SERVER_URL = "http://localhost:5000";

const token = localStorage.getItem("aurivaToken");
const savedUser = JSON.parse(localStorage.getItem("aurivaUser") || "{}");

// ==========================================
// DOM ELEMENTS
// ==========================================

const conversationList = document.getElementById("conversationList");
const messageSearchInput = document.getElementById("messageSearchInput");
const newMessageButton = document.getElementById("newMessageButton");
const startNewMessageButton = document.getElementById("startNewMessageButton");

const messagesChat = document.getElementById("messagesChat");
const emptyChatState = document.getElementById("emptyChatState");
const activeChat = document.getElementById("activeChat");

const chatUserAvatar = document.getElementById("chatUserAvatar");
const chatUserName = document.getElementById("chatUserName");
const chatUserStatus = document.getElementById("chatUserStatus");

const chatMessages = document.getElementById("chatMessages");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");
const attachImageButton = document.getElementById("attachImageButton");
const messageImageInput = document.getElementById("messageImageInput");
const sendMessageButton = document.getElementById("sendMessageButton");

const newMessageModal = document.getElementById("newMessageModal");
const closeNewMessageModal = document.getElementById("closeNewMessageModal");
const newMessageSearch = document.getElementById("newMessageSearch");
const newMessageUsers = document.getElementById("newMessageUsers");

const chatOptionsButton = document.getElementById("chatOptionsButton");

// ==========================================
// STATE
// ==========================================

let conversations = [];

let activeChatUser = null;
let activeChatUserId = null;

let selectedImage = null;
let selectedReplyMessage = null;

let pinnedMessages = [];

let searchTimer = null;
let newUserSearchTimer = null;
let refreshTimer = null;

let isLoadingConversations = false;
let isLoadingMessages = false;
let isSendingMessage = false;

let pendingMessageUserId = null;

let pinnedChats = [];

let isBlockedByMe = false;
let isBlockedByOther = false;

let selectionMode = false;
let selectedChatIds = new Set();

let chatOptionsMenu = null;
let selectionToolbar = null;

let openMessageMenu = null;

// ==========================================
// AUTHENTICATION
// ==========================================

if (!token) {
    alert("Please login to access your messages.");
    window.location.href = "login.html";
}

// ==========================================
// API HELPER
// ==========================================

async function apiRequest(url, options = {}) {
    const headers = {
        Authorization: `Bearer ${token}`,
        ...(options.headers || {})
    };

    const response = await fetch(url, {
        ...options,
        headers
    });

    let data;

    try {
        data = await response.json();
    } catch (error) {
        throw new Error(
            `Server returned an invalid response (${response.status}).`
        );
    }

    if (!response.ok) {
        const requestError = new Error(
            data.message || `Request failed (${response.status}).`
        );

        requestError.status = response.status;
        requestError.code = data.code;

        throw requestError;
    }

    return data;
}

// ==========================================
// COMMON HELPERS
// ==========================================

function getUserId(user) {
    if (!user) return "";

    return String(user._id || user.id || "");
}

function getCurrentUserId() {
    return getUserId(savedUser);
}

function getMessageId(message) {
    if (!message) return "";

    return String(message._id || message.id || "");
}

function getImageUrl(path) {
    if (!path) return "";

    if (
        path.startsWith("http://") ||
        path.startsWith("https://") ||
        path.startsWith("data:")
    ) {
        return path;
    }

    return `${SERVER_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

function getInitials(name = "User") {
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(word => word.charAt(0).toUpperCase())
        .join("");
}

function formatMessageTime(date) {
    if (!date) return "";

    const messageDate = new Date(date);

    if (Number.isNaN(messageDate.getTime())) return "";

    return messageDate.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatConversationTime(date) {
    if (!date) return "";

    const messageDate = new Date(date);

    if (Number.isNaN(messageDate.getTime())) return "";

    const now = new Date();

    const sameDay =
        messageDate.getDate() === now.getDate() &&
        messageDate.getMonth() === now.getMonth() &&
        messageDate.getFullYear() === now.getFullYear();

    if (sameDay) {
        return formatMessageTime(date);
    }

    return messageDate.toLocaleDateString([], {
        day: "2-digit",
        month: "short"
    });
}

function createAvatar(user, className = "message-avatar") {
    const avatar = document.createElement("div");

    avatar.className = className;

    const imageUrl = getImageUrl(user?.profilePicture);

    if (imageUrl) {
        const image = document.createElement("img");

        image.src = imageUrl;
        image.alt = user?.name || "User";
        image.loading = "lazy";

        image.onerror = () => {
            image.remove();
            avatar.textContent = getInitials(user?.name);
        };

        avatar.appendChild(image);
    } else {
        avatar.textContent = getInitials(user?.name);
    }

    return avatar;
}

function showError(container, message) {
    if (!container) return;

    container.innerHTML = "";

    const error = document.createElement("p");

    error.className = "messages-error";
    error.textContent = message;

    container.appendChild(error);
}

function isPinned(userId) {
    return pinnedChats.includes(String(userId));
}

function getMessagePreview(message) {
    if (!message) return "Message";

    if (message.text) return message.text;

    if (message.imageUrl || message.image) return "📷 Photo";

    return "Message";
}

function getSenderName(message) {
    return (
        message?.sender?.name ||
        message?.sender?.username ||
        "User"
    );
}

// ==========================================
// DYNAMIC UI STYLES
// ==========================================

function injectMessagesFeatureStyles() {
    if (document.getElementById("aurivaMessagesFeatureStyles")) {
        return;
    }

    const style = document.createElement("style");

    style.id = "aurivaMessagesFeatureStyles";

    style.textContent = `
        .auriva-chat-options-wrapper {
            position: relative;
            margin-left: auto;
        }

        .auriva-chat-options-menu {
            position: absolute;
            top: calc(100% + 8px);
            right: 0;
            z-index: 9999;
            width: 210px;
            padding: 7px;
            background: var(--card-bg, #fff);
            color: var(--text-color, #222);
            border: 1px solid rgba(128,128,128,.22);
            border-radius: 12px;
            box-shadow: 0 10px 35px rgba(0,0,0,.16);
        }

        .auriva-chat-options-menu button {
            display: block;
            width: 100%;
            padding: 11px 12px;
            border: none;
            border-radius: 7px;
            background: transparent;
            color: inherit;
            text-align: left;
            font: inherit;
            cursor: pointer;
        }

        .auriva-chat-options-menu button:hover {
            background: rgba(128,128,128,.12);
        }

        .auriva-chat-options-menu button.danger {
            color: #e5484d;
        }

        .auriva-chat-options-menu[hidden] {
            display: none !important;
        }

        .auriva-selection-toolbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 10px 12px;
            margin-bottom: 8px;
            border-radius: 9px;
            background: var(--card-bg, #fff);
            border: 1px solid rgba(128,128,128,.2);
        }

        .auriva-selection-toolbar[hidden] {
            display: none !important;
        }

        .auriva-selection-actions {
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .auriva-selection-toolbar button {
            padding: 7px 11px;
            border: 1px solid rgba(128,128,128,.3);
            border-radius: 7px;
            background: transparent;
            color: inherit;
            cursor: pointer;
        }

        .auriva-selection-toolbar button.auriva-delete-selected {
            color: #e5484d;
            border-color: #e5484d;
        }

        .conversation-item {
            position: relative;
        }

        .auriva-conversation-select {
            width: 17px;
            height: 17px;
            flex-shrink: 0;
            cursor: pointer;
            accent-color: #7c5cff;
        }

        .auriva-pinned-indicator {
            display: inline-block;
            margin-left: 5px;
            font-size: 12px;
        }

        .conversation-item.auriva-selected {
            background: rgba(124,92,255,.10);
            outline: 1px solid rgba(124,92,255,.4);
        }

        .messages-mobile-back {
            display: none;
            flex-shrink: 0;
            width: 35px;
            height: 35px;
            margin-right: 8px;
            border: none;
            border-radius: 50%;
            background: transparent;
            color: inherit;
            font-size: 27px;
            cursor: pointer;
        }

        /* PINNED MESSAGES STRIP */

        .auriva-pinned-messages {
            display: none;
            flex-direction: column;
            gap: 6px;
            padding: 9px 14px;
            background: transparent;
            // border-bottom: 1px solid rgba(128,128,128,.18);
            flex-shrink: 0;
        }

        .auriva-pinned-messages.has-pins {
            display: flex;
        }

        .auriva-pinned-messages-title {
            display: flex;
            align-items: center;
            gap: 7px;
            font-size: 12px;
            font-weight: 700;
            opacity: .75;
        }

        .auriva-pinned-message-list {
            display: flex;
            flex-direction: column;
            gap: 5px;
            max-height: 50px;
            overflow-y: auto;
        }

        .auriva-pinned-message-item {
            display: flex;
            align-items: center;
            gap: 9px;
            width: 100%;
            padding: 7px 10px;
            border: 1px solid rgba(128,128,128,.15);
            border-radius: 8px;
            background: rgba(128,128,128,.06);
            color: inherit;
            text-align: left;
            cursor: pointer;
            font: inherit;
            min-width: 0;
        }

        .auriva-pinned-message-item:hover {
            background: rgba(124,92,255,.10);
        }

        .auriva-pinned-message-icon {
            flex-shrink: 0;
            font-size: 14px;
        }

        .auriva-pinned-message-content {
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 2px;
        }

        .auriva-pinned-message-sender {
            font-size: 11px;
            font-weight: 700;
            opacity: .7;
        }

        .auriva-pinned-message-text {
            font-size: 12px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        /* MESSAGE ACTIONS */

        .message-row {
            position: relative;
            scroll-margin: 90px;
        }

        .auriva-message-actions {
            position: relative;
            display: inline-flex;
            align-items: center;
            align-self: center;
            flex-shrink: 0;
        }

        .auriva-message-menu-button {
            width: 28px;
            height: 30px;
            border: none;
            border-radius: 50%;
            background: transparent;
            color: inherit;
            font-size: 20px;
            cursor: pointer;
            opacity: .65;
        }

        .auriva-message-menu-button:hover {
            background: rgba(128,128,128,.15);
            opacity: 1;
        }

        // .auriva-message-action-menu {
        //     position: absolute;
        //     top: 30px;
        //     right: 0;
        //     z-index: 10000;
        //     width: 190px;
        //     padding: 6px;
        //     background: var(--card-bg, #fff);
        //     color: var(--text-color, #222);
        //     border: 1px solid rgba(128,128,128,.2);
        //     border-radius: 10px;
        //     box-shadow: 0 8px 25px rgba(0,0,0,.16);
        // }
/* MESSAGE ACTION MENU - SMART POSITION */

.auriva-message-actions {
    position: relative;
    flex-shrink: 0;
}

.auriva-message-action-menu {
    position: fixed !important;
    z-index: 999999 !important;

    width: 200px;
    max-width: calc(100vw - 24px);

    padding: 6px;

    background: var(--card-bg, #fff);
    color: var(--text-color, #222);

    border: 1px solid rgba(128,128,128,.2);
    border-radius: 10px;

    box-shadow: 0 8px 25px rgba(0,0,0,.25);

    overflow-y: auto;
    overscroll-behavior: contain;
}

.auriva-message-action-menu[hidden] {
    display: none !important;
}

.auriva-message-action-menu button {
    display: block;
    width: 100%;
    padding: 11px 12px;

    border: none;
    border-radius: 7px;

    background: transparent;
    color: inherit;

    text-align: left;
    font: inherit;
    cursor: pointer;
}

.auriva-message-action-menu button:hover {
    background: rgba(128,128,128,.12);
}
        .auriva-message-action-menu[hidden] {
            display: none !important;
        }

        .auriva-message-action-menu button {
            display: block;
            width: 100%;
            padding: 10px;
            border: none;
            border-radius: 7px;
            background: transparent;
            color: inherit;
            text-align: left;
            font: inherit;
            cursor: pointer;
        }

        .auriva-message-action-menu button:hover {
            background: rgba(128,128,128,.12);
        }

        .auriva-message-action-menu button.danger {
            color: #e5484d;
        }

        .auriva-message-pinned {
            display: block;
            margin-bottom: 5px;
            font-size: 11px;
            opacity: .8;
        }

        /* PINNED MESSAGE HIGHLIGHT */

        .auriva-message-highlight .message-bubble {
            outline: 2px solid #8b70ff;
            box-shadow: 0 0 0 5px rgba(124,92,255,.14);
            animation: aurivaMessageHighlight 1.8s ease;
        }

        @keyframes aurivaMessageHighlight {
            0%, 100% {
                box-shadow: 0 0 0 5px rgba(124,92,255,.14);
            }
            50% {
                box-shadow: 0 0 0 9px rgba(124,92,255,.25);
            }
        }

        /* REPLY PREVIEW ABOVE INPUT */

        .auriva-reply-preview {
            display: none;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            width: 100%;
            padding: 9px 12px;
            margin-bottom: 8px;
            border-left: 3px solid #8064ff;
            border-radius: 7px;
            background: rgba(124,92,255,.09);
            box-sizing: border-box;
        }

        .auriva-reply-preview.active {
            display: flex;
        }

        .auriva-reply-preview-content {
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 3px;
        }

        .auriva-reply-preview-label {
            font-size: 11px;
            font-weight: 700;
            color: #8064ff;
        }

        .auriva-reply-preview-text {
            font-size: 12px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            opacity: .85;
        }

        .auriva-reply-cancel {
            flex-shrink: 0;
            width: 27px;
            height: 27px;
            border: none;
            border-radius: 50%;
            background: transparent;
            color: inherit;
            font-size: 20px;
            cursor: pointer;
        }

        .auriva-reply-cancel:hover {
            background: rgba(128,128,128,.15);
        }

        /* REPLY QUOTE INSIDE MESSAGE */

        .auriva-reply-quote {
            display: flex;
            flex-direction: column;
            gap: 4px;
            padding: 7px 9px;
            margin-bottom: 7px;
            border-left: 3px solid #8064ff;
            border-radius: 5px;
            background: rgba(128,128,128,.10);
            cursor: pointer;
            max-width: 100%;
        }

        .auriva-reply-quote-sender {
            font-size: 11px;
            font-weight: 700;
            color: #8064ff;
        }

        .auriva-reply-quote-text {
            font-size: 12px;
            opacity: .8;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        @media (max-width: 768px) {
            .messages-mobile-back {
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }

            .auriva-chat-options-menu {
                position: fixed;
                top: auto;
                right: 12px;
                margin-top: 45px;
            }

            .auriva-pinned-messages {
                padding: 8px 10px;
                height:65px;
            }

            .auriva-pinned-message-list {
                max-height: 100px;
            }
        }

        @media (max-width: 600px) {
            .auriva-message-action-menu {
                position: fixed;
                right: 12px;
                width: 190px;
            }
        }
    `;

    document.head.appendChild(style);
}

// ==========================================
// PINNED MESSAGE STRIP ELEMENT
// ==========================================

function createPinnedMessagesContainer() {
    if (!activeChat) return null;

    let container = activeChat.querySelector(
        ".auriva-pinned-messages"
    );

    if (container) return container;

    const header = activeChat.querySelector(".chat-header");

    if (!header) return null;

    container = document.createElement("div");

    container.className = "auriva-pinned-messages";

    const title = document.createElement("div");

    title.className = "auriva-pinned-messages-title";
    title.textContent = "";

    const list = document.createElement("div");

    list.className = "auriva-pinned-message-list";

    container.append(title, list);

    header.insertAdjacentElement("afterend", container);

    return container;
}

function renderPinnedMessages() {
    const container = createPinnedMessagesContainer();

    if (!container) return;

    const list = container.querySelector(
        ".auriva-pinned-message-list"
    );

    if (!list) return;

    list.innerHTML = "";

    const validPinnedMessages = (pinnedMessages || [])
        .filter(message => getMessageId(message))
        .slice(0, 3);

    if (validPinnedMessages.length === 0) {
        container.classList.remove("has-pins");
        return;
    }

    container.classList.add("has-pins");

    validPinnedMessages.forEach(message => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "auriva-pinned-message-item";

        const icon = document.createElement("span");

        icon.className = "auriva-pinned-message-icon";
        icon.textContent = "📌";

        const content = document.createElement("span");

        content.className = "auriva-pinned-message-content";

        const sender = document.createElement("span");

        sender.className = "auriva-pinned-message-sender";
        sender.textContent = getSenderName(message);

        const preview = document.createElement("span");

        preview.className = "auriva-pinned-message-text";
        preview.textContent = getMessagePreview(message);

        content.append(sender, preview);
        button.append(icon, content);

        button.title = "Go to original message";

        button.addEventListener("click", () => {
            scrollToMessage(getMessageId(message));
        });

        list.appendChild(button);
    });
}

// ==========================================
// SCROLL TO ORIGINAL MESSAGE
// ==========================================

function scrollToMessage(messageId) {
    if (!messageId || !chatMessages) return;

    const target = chatMessages.querySelector(
        `[data-message-id="${CSS.escape(String(messageId))}"]`
    );

    if (!target) {
        alert("This message is not available in this conversation.");
        return;
    }

    target.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });

    target.classList.remove("auriva-message-highlight");

    // Restart the highlight animation.
    void target.offsetWidth;

    target.classList.add("auriva-message-highlight");

    setTimeout(() => {
        target.classList.remove("auriva-message-highlight");
    }, 2000);
}

// ==========================================
// CHAT SCROLL HELPERS
// ==========================================

function scrollChatToBottom(behavior = "auto") {
    if (!chatMessages) return;

    requestAnimationFrame(() => {
        chatMessages.scrollTo({
            top: chatMessages.scrollHeight,
            behavior
        });
    });
}

// ==========================================
// LOAD CONVERSATIONS
// ==========================================

async function loadConversations() {
    if (!token || isLoadingConversations) return;

    isLoadingConversations = true;

    try {
        const data = await apiRequest(
            `${API_BASE_URL}/messages/conversations`
        );

        conversations = data.conversations || [];

        if (Array.isArray(data.pinnedChats)) {
            pinnedChats = data.pinnedChats.map(String);
        }

        renderConversations();

    } catch (error) {
        console.error("Conversation loading error:", error);

        if (conversationList) {
            showError(conversationList, error.message);
        }

    } finally {
        isLoadingConversations = false;
    }
}

// ==========================================
// SELECTION TOOLBAR
// ==========================================

function createSelectionToolbar() {
    if (!conversationList || selectionToolbar) return;

    selectionToolbar = document.createElement("div");

    selectionToolbar.className = "auriva-selection-toolbar";
    selectionToolbar.hidden = true;

    const count = document.createElement("span");

    count.className = "auriva-selection-count";
    count.textContent = "0 selected";

    const actions = document.createElement("div");

    actions.className = "auriva-selection-actions";

    const cancelButton = document.createElement("button");

    cancelButton.type = "button";
    cancelButton.textContent = "Cancel";

    cancelButton.addEventListener("click", () => {
        exitSelectionMode();
    });

    const deleteButton = document.createElement("button");

    deleteButton.type = "button";
    deleteButton.className = "auriva-delete-selected";
    deleteButton.textContent = "Delete selected";

    deleteButton.addEventListener(
        "click",
        deleteSelectedConversations
    );

    actions.append(cancelButton, deleteButton);
    selectionToolbar.append(count, actions);

    conversationList.parentElement.insertBefore(
        selectionToolbar,
        conversationList
    );
}

function updateSelectionToolbar() {
    if (!selectionToolbar) return;

    const count = selectionToolbar.querySelector(
        ".auriva-selection-count"
    );

    if (count) {
        count.textContent = `${selectedChatIds.size} selected`;
    }

    selectionToolbar.hidden = !selectionMode;
}

function enterSelectionMode() {
    selectionMode = true;
    selectedChatIds.clear();

    createSelectionToolbar();
    updateSelectionToolbar();
    renderConversations();
}

function exitSelectionMode() {
    selectionMode = false;
    selectedChatIds.clear();

    updateSelectionToolbar();
    renderConversations();
}

// ==========================================
// RENDER CONVERSATIONS
// ==========================================

function renderConversations() {
    if (!conversationList) return;

    createSelectionToolbar();

    const searchTerm = (
        messageSearchInput?.value || ""
    ).trim().toLowerCase();

    conversationList.innerHTML = "";

    const filtered = conversations.filter(conversation => {
        const user = conversation.user;

        if (!user) return false;

        const name = (user.name || "").toLowerCase();
        const username = (user.username || "").toLowerCase();

        return (
            name.includes(searchTerm) ||
            username.includes(searchTerm)
        );
    });

    if (filtered.length === 0) {
        const empty = document.createElement("p");

        empty.className = "messages-empty";
        empty.textContent = searchTerm
            ? "No conversations found."
            : "No messages yet. Start a conversation!";

        conversationList.appendChild(empty);

        updateSelectionToolbar();

        return;
    }

    filtered.forEach(conversation => {
        const user = conversation.user;
        const userId = getUserId(user);
        const lastMessage = conversation.lastMessage || {};

        const item = document.createElement("div");

        item.className = "conversation-item";

        if (userId === activeChatUserId) {
            item.classList.add("active");
        }

        if (selectedChatIds.has(userId)) {
            item.classList.add("auriva-selected");
        }

        item.addEventListener("click", event => {
            if (selectionMode) {
                event.preventDefault();
                toggleSelectedChat(userId);
                return;
            }

            openChat(user);
        });

        if (selectionMode) {
            const checkbox = document.createElement("input");

            checkbox.type = "checkbox";
            checkbox.className = "auriva-conversation-select";
            checkbox.checked = selectedChatIds.has(userId);

            checkbox.setAttribute(
                "aria-label",
                `Select ${user.name || "conversation"}`
            );

            checkbox.addEventListener("click", event => {
                event.stopPropagation();
            });

            checkbox.addEventListener("change", () => {
                toggleSelectedChat(userId);
            });

            item.appendChild(checkbox);
        }

        item.appendChild(
            createAvatar(user, "conversation-avatar")
        );

        const details = document.createElement("div");

        details.className = "conversation-details";

        const topRow = document.createElement("div");

        topRow.className = "conversation-top";

        const name = document.createElement("h4");

        name.className = "conversation-name";
        name.textContent = user.name || user.username || "User";

        if (isPinned(userId)) {
            const pin = document.createElement("span");

            pin.className = "auriva-pinned-indicator";
            pin.textContent = "📌";
            pin.title = "Pinned chat";

            name.appendChild(pin);
        }

        const time = document.createElement("span");

        time.className = "conversation-time";
        time.textContent = formatConversationTime(
            lastMessage.createdAt
        );

        topRow.append(name, time);

        const bottomRow = document.createElement("div");

        bottomRow.className = "conversation-bottom";

        const preview = document.createElement("p");

        preview.className = "conversation-preview";

        preview.textContent =
            lastMessage.text ||
            (lastMessage.imageUrl
                ? "📷 Photo"
                : "Start a conversation");

        bottomRow.appendChild(preview);

        const unreadCount = Number(conversation.unreadCount || 0);

        if (unreadCount > 0) {
            const badge = document.createElement("span");

            badge.className = "conversation-unread";
            badge.textContent = unreadCount > 99
                ? "99+"
                : String(unreadCount);

            bottomRow.appendChild(badge);
        }

        details.append(topRow, bottomRow);
        item.appendChild(details);

        conversationList.appendChild(item);
    });

    updateSelectionToolbar();
}

function toggleSelectedChat(userId) {
    if (selectedChatIds.has(userId)) {
        selectedChatIds.delete(userId);
    } else {
        selectedChatIds.add(userId);
    }

    updateSelectionToolbar();
    renderConversations();
}

// ==========================================
// BULK DELETE
// ==========================================

async function deleteSelectedConversations() {
    if (selectedChatIds.size === 0) {
        alert("Please select at least one conversation.");
        return;
    }

    const confirmed = confirm(
        `Delete ${selectedChatIds.size} selected conversation(s)?`
    );

    if (!confirmed) return;

    try {
        const data = await apiRequest(
            `${API_BASE_URL}/messages/conversations/bulk`,
            {
                method: "DELETE",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    userIds: Array.from(selectedChatIds)
                })
            }
        );

        if (selectedChatIds.has(activeChatUserId)) {
            closeActiveChat();
        }

        exitSelectionMode();

        await loadConversations();

        alert(data.message || "Selected conversations deleted.");

    } catch (error) {
        console.error("Bulk delete error:", error);
        alert(error.message);
    }
}

// ==========================================
// OPEN CHAT
// ==========================================

async function openChat(user) {
    if (!user) return;

    const userId = getUserId(user);

    if (!userId) return;

    activeChatUser = user;
    activeChatUserId = userId;

    pinnedMessages = [];

    clearReplySelection();
    closeChatOptionsMenu();
    closeMessageActionMenus();

    if (selectionMode) {
        exitSelectionMode();
    }

    if (emptyChatState) {
        emptyChatState.hidden = true;
        emptyChatState.style.display = "none";
    }

    if (activeChat) {
        activeChat.hidden = false;
        activeChat.style.display = "flex";
    }

    if (messagesChat) {
        messagesChat.classList.add("mobile-chat-open");
    }

    updateChatHeader(user);
    renderPinnedMessages();
    renderConversations();

    requestAnimationFrame(() => {
        adjustMobileChatViewport();
        scrollChatToBottom();
    });

    await loadMessages(userId);

    requestAnimationFrame(() => {
        adjustMobileChatViewport();
        scrollChatToBottom();
    });
}

// ==========================================
// CLOSE ACTIVE CHAT
// ==========================================

function closeActiveChat() {
    activeChatUser = null;
    activeChatUserId = null;

    pinnedMessages = [];

    isBlockedByMe = false;
    isBlockedByOther = false;

    clearReplySelection();

    closeChatOptionsMenu();
    closeMessageActionMenus();

    if (messagesChat) {
        messagesChat.classList.remove("mobile-chat-open");
    }

    if (activeChat) {
        activeChat.hidden = true;
        activeChat.style.display = "none";
    }

    if (emptyChatState) {
        emptyChatState.hidden = false;
        emptyChatState.style.display = "flex";
    }

    resetMobileChatViewport();
    updateMessageInputState();
    renderConversations();
}

// ==========================================
// CHAT HEADER
// ==========================================

function updateChatHeader(user) {
    if (chatUserName) {
        chatUserName.textContent =
            user.name || user.username || "User";
    }

    if (chatUserStatus) {
        chatUserStatus.textContent = "AURIVA Member";
    }

    if (chatUserAvatar) {
        const imageUrl = getImageUrl(user.profilePicture);

        if (imageUrl) {
            chatUserAvatar.src = imageUrl;
            chatUserAvatar.alt = user.name || "User";
            chatUserAvatar.style.display = "block";

            chatUserAvatar.onerror = () => {
                chatUserAvatar.removeAttribute("src");
                chatUserAvatar.alt = getInitials(user.name);
            };
        } else {
            chatUserAvatar.removeAttribute("src");
            chatUserAvatar.alt = getInitials(user.name);
        }
    }

    createMobileBackButton();
    createChatOptionsMenu();
    createPinnedMessagesContainer();
}

// ==========================================
// LOAD MESSAGES
// ==========================================

async function loadMessages(userId, silent = false) {
    if (!userId) return;

    if (isLoadingMessages) {
        pendingMessageUserId = userId;
        return;
    }

    isLoadingMessages = true;

    try {
        const data = await apiRequest(
            `${API_BASE_URL}/messages/${encodeURIComponent(userId)}`
        );

        if (activeChatUserId !== userId) return;

        isBlockedByMe = Boolean(data.isBlockedByMe);
        isBlockedByOther = Boolean(data.isBlockedByOther);

        updateMessageInputState();

        const messages = data.messages || [];

        pinnedMessages = Array.isArray(data.pinnedMessages)
            ? data.pinnedMessages.slice(0, 3)
            : messages.filter(message => message.isPinned).slice(0, 3);

        renderPinnedMessages();
        renderMessages(messages, silent);

        const currentConversation = conversations.find(
            conversation =>
                getUserId(conversation.user) === userId
        );

        if (currentConversation) {
            currentConversation.unreadCount = 0;
        }

        renderConversations();

        try {
            await apiRequest(
                `${API_BASE_URL}/messages/${encodeURIComponent(userId)}/read`,
                { method: "PATCH" }
            );
        } catch (error) {
            console.warn("Read status update failed:", error);
        }

    } catch (error) {
        console.error("Message loading error:", error);

        if (!silent && activeChatUserId === userId) {
            showError(chatMessages, error.message);
        }

    } finally {
        isLoadingMessages = false;

        if (pendingMessageUserId) {
            const nextUserId = pendingMessageUserId;

            pendingMessageUserId = null;

            if (nextUserId === activeChatUserId) {
                loadMessages(nextUserId);
            }
        }
    }
}

// ==========================================
// MESSAGE INPUT BLOCK STATE
// ==========================================

function updateMessageInputState() {
    const blocked = isBlockedByMe || isBlockedByOther;

    if (messageInput) {
        messageInput.disabled = blocked;

        messageInput.placeholder = isBlockedByMe
            ? "You blocked this user"
            : isBlockedByOther
                ? "You cannot message this user"
                : "Type a message...";
    }

    if (sendMessageButton) {
        sendMessageButton.disabled = blocked || isSendingMessage;
    }

    if (attachImageButton) {
        attachImageButton.disabled = blocked;
    }

    if (messageImageInput) {
        messageImageInput.disabled = blocked;
    }

    let notice = document.getElementById("aurivaBlockNotice");

    if (blocked) {
        if (!notice && messageForm) {
            notice = document.createElement("p");

            notice.id = "aurivaBlockNotice";

            notice.style.cssText =
                "width:100%;text-align:center;padding:9px;font-size:13px;color:#e5484d;";

            messageForm.parentElement.insertBefore(
                notice,
                messageForm
            );
        }

        if (notice) {
            notice.textContent = isBlockedByMe
                ? "You have blocked this user. Unblock to send messages."
                : "This user has blocked you.";
        }
    } else if (notice) {
        notice.remove();
    }
}

// ==========================================
// REPLY PREVIEW ELEMENT
// ==========================================

function createReplyPreview() {
    if (!messageForm) return null;

    let preview = document.getElementById(
        "aurivaReplyPreview"
    );

    if (preview) return preview;

    preview = document.createElement("div");

    preview.id = "aurivaReplyPreview";
    preview.className = "auriva-reply-preview";

    const content = document.createElement("div");

    content.className = "auriva-reply-preview-content";

    const label = document.createElement("span");

    label.className = "auriva-reply-preview-label";
    label.textContent = "Replying to";

    const text = document.createElement("span");

    text.className = "auriva-reply-preview-text";

    text.id = "aurivaReplyPreviewText";

    content.append(label, text);

    const cancelButton = document.createElement("button");

    cancelButton.type = "button";
    cancelButton.className = "auriva-reply-cancel";
    cancelButton.textContent = "×";
    cancelButton.title = "Cancel reply";

    cancelButton.addEventListener("click", clearReplySelection);

    preview.append(content, cancelButton);

    // Keep reply preview separate from the text input.
    // It is inserted at the top of the message form.
    messageForm.insertBefore(
        preview,
        messageForm.firstChild
    );

    return preview;
}

// ==========================================
// REPLY TO MESSAGE
// ==========================================

function replyToMessage(message) {
    if (!message || !getMessageId(message)) return;

    if (isBlockedByMe || isBlockedByOther) return;

    selectedReplyMessage = message;

    const preview = createReplyPreview();

    const previewText = document.getElementById(
        "aurivaReplyPreviewText"
    );

    if (previewText) {
        previewText.textContent =
            `${getSenderName(message)}: ${getMessagePreview(message)}`;
    }

    if (preview) {
        preview.classList.add("active");
    }

    // IMPORTANT:
    // Do not put the original message inside messageInput.
    // The input stays empty for the new reply text.
    if (messageInput) {
        messageInput.focus();
    }
}

function clearReplySelection() {
    selectedReplyMessage = null;

    const preview = document.getElementById(
        "aurivaReplyPreview"
    );

    if (preview) {
        preview.classList.remove("active");
    }
}

// ==========================================
// CREATE REPLY QUOTE INSIDE MESSAGE
// ==========================================

function createReplyQuote(message) {
    const originalMessage = message.replyTo;

    if (!originalMessage || typeof originalMessage !== "object") {
        return null;
    }

    const quote = document.createElement("div");

    quote.className = "auriva-reply-quote";

    const sender = document.createElement("span");

    sender.className = "auriva-reply-quote-sender";

    sender.textContent = getSenderName(originalMessage);

    const preview = document.createElement("span");

    preview.className = "auriva-reply-quote-text";

    preview.textContent = getMessagePreview(originalMessage);

    quote.append(sender, preview);

    const originalId = getMessageId(originalMessage);

    if (originalId) {
        quote.title = "Go to original message";

        quote.addEventListener("click", () => {
            scrollToMessage(originalId);
        });
    }

    return quote;
}

// ==========================================
// RENDER MESSAGES
// ==========================================

function renderMessages(messages, silent = false) {
    if (!chatMessages) return;

    const wasAtBottom =
        chatMessages.scrollHeight -
        chatMessages.scrollTop -
        chatMessages.clientHeight < 100;

    closeMessageActionMenus();

    chatMessages.innerHTML = "";

    if (!messages.length) {
        const empty = document.createElement("p");

        empty.className = "messages-empty-chat";
        empty.textContent = "Say hello and start chatting!";

        chatMessages.appendChild(empty);

        return;
    }

    messages.forEach(message => {
        const messageId = getMessageId(message);

        const senderId = getUserId(message.sender);

        const isSent = senderId === getCurrentUserId();

        const row = document.createElement("div");

        row.className = `message-row ${isSent ? "sent" : "received"}`;

        if (messageId) {
            row.dataset.messageId = messageId;
            row.id = `auriva-message-${messageId}`;
        }

        const bubble = document.createElement("div");

        bubble.className = "message-bubble";

        // Pinned indicator
        if (message.isPinned) {
            const pinned = document.createElement("span");

            pinned.className = "auriva-message-pinned";
            pinned.textContent = "📌 Pinned message";

            bubble.appendChild(pinned);
        }

        // Reply quote
        const replyQuote = createReplyQuote(message);

        if (replyQuote) {
            bubble.appendChild(replyQuote);
        }

        // Image
        const imagePath = message.imageUrl || message.image;

        if (imagePath) {
            const image = document.createElement("img");

            image.className = "message-image";
            image.src = getImageUrl(imagePath);
            image.alt = "Shared image";
            image.loading = "lazy";

            image.addEventListener("click", () => {
                window.open(
                    image.src,
                    "_blank",
                    "noopener,noreferrer"
                );
            });

            bubble.appendChild(image);
        }

        // Text
        if (message.text) {
            const text = document.createElement("p");

            text.className = "message-text";
            text.textContent = message.text;

            bubble.appendChild(text);
        }

        // Meta
        const meta = document.createElement("div");

        meta.className = "message-meta";

        const time = document.createElement("span");

        time.className = "message-time";
        time.textContent = formatMessageTime(message.createdAt);

        meta.appendChild(time);

        if (isSent) {
            const status = document.createElement("span");

            status.className = "message-read-status";
            status.textContent = message.readAt ? "✓✓" : "✓";

            meta.appendChild(status);
        }

        bubble.appendChild(meta);

        // Message actions
        const actionsWrapper = document.createElement("div");

        actionsWrapper.className = "auriva-message-actions";

        const menuButton = document.createElement("button");

        menuButton.type = "button";
        menuButton.className = "auriva-message-menu-button";
        menuButton.textContent = "⋮";
        menuButton.title = "Message options";

        menuButton.setAttribute(
            "aria-label",
            "Message options"
        );

        const menu = document.createElement("div");

        menu.className = "auriva-message-action-menu";
        menu.hidden = true;

        const menuOptions = [
            {
                label: message.isPinned
                    ? "Unpin Message"
                    : "Pin Message",
                action: () => togglePinMessage(messageId, message)
            },
            {
                label: "Copy Message",
                action: () => copyMessage(message)
            },
            {
                label: "Reply",
                action: () => replyToMessage(message)
            },
            {
                label: "Share / Forward",
                action: () => forwardMessage(messageId)
            },
            {
                label: "Delete for Me",
                action: () => deleteMessageForMe(messageId),
                danger: true
            }
        ];

        if (isSent) {
            menuOptions.push({
                label: "Delete for Everyone",
                action: () => deleteMessageForEveryone(messageId),
                danger: true
            });
        }

        menuOptions.forEach(option => {
            const button = document.createElement("button");

            button.type = "button";
            button.textContent = option.label;

            if (option.danger) {
                button.classList.add("danger");
            }

            button.addEventListener("click", async event => {
                event.stopPropagation();

                closeMessageActionMenus();

                await option.action();
            });

            menu.appendChild(button);
        });

        // menuButton.addEventListener("click", event => {
        //     event.stopPropagation();

        //     const shouldOpen = menu.hidden;

        //     closeMessageActionMenus();

        //     if (shouldOpen) {
        //         menu.hidden = false;
        //         openMessageMenu = menu;
        //     }
        // });
        menuButton.addEventListener("click", event => {
    event.stopPropagation();

    const shouldOpen = menu.hidden;

    closeMessageActionMenus();

    if (shouldOpen) {
        menu.hidden = false;

        positionMessageActionMenu(menu, menuButton);

        openMessageMenu = menu;
    }
});

        actionsWrapper.append(menuButton, menu);

        row.append(bubble, actionsWrapper);

        chatMessages.appendChild(row);
    });

    if (!silent || wasAtBottom) {
        scrollChatToBottom();
    }
}

// ==========================================
// SEND MESSAGE
// ==========================================

if (messageForm) {
    messageForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (!activeChatUserId || isSendingMessage) return;

        if (isBlockedByMe || isBlockedByOther) {
            alert("You cannot send messages to this user.");
            return;
        }

        const receiverId = activeChatUserId;

        const text = messageInput?.value.trim() || "";

        if (!text && !selectedImage) return;

        const formData = new FormData();

        if (text) {
            formData.append("text", text);
        }

        if (selectedImage) {
            formData.append("image", selectedImage);
        }

        // Send original message ID as replyTo.
        if (selectedReplyMessage) {
            const replyMessageId = getMessageId(
                selectedReplyMessage
            );

            if (replyMessageId) {
                formData.append("replyTo", replyMessageId);
            }
        }

        isSendingMessage = true;

        if (sendMessageButton) {
            sendMessageButton.disabled = true;
        }

        try {
            await apiRequest(
                `${API_BASE_URL}/messages/${encodeURIComponent(receiverId)}`,
                {
                    method: "POST",
                    body: formData
                }
            );

            if (messageInput) {
                messageInput.value = "";
            }

            clearSelectedImage();
            clearReplySelection();

            await loadConversations();

            await loadMessages(receiverId);

            scrollChatToBottom("smooth");

            messageInput?.focus({ preventScroll: true });

        } catch (error) {
            console.error("Send message error:", error);

            alert(error.message || "Message could not be sent.");

            if (error.code === "USER_BLOCKED") {
                isBlockedByMe = true;
                updateMessageInputState();
            }

        } finally {
            isSendingMessage = false;
            updateMessageInputState();
        }
    });
}

// ==========================================
// IMAGE ATTACHMENT
// ==========================================

if (attachImageButton && messageImageInput) {
    attachImageButton.addEventListener("click", () => {
        if (isBlockedByMe || isBlockedByOther) return;

        messageImageInput.click();
    });
}

if (messageImageInput) {
    messageImageInput.addEventListener("change", () => {
        const file = messageImageInput.files?.[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            alert("Only JPG, PNG and WEBP images are allowed.");

            messageImageInput.value = "";

            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            alert("Image size must be less than 5MB.");

            messageImageInput.value = "";

            return;
        }

        selectedImage = file;

        showImagePreview(file);
    });
}

// ==========================================
// IMAGE PREVIEW
// ==========================================

function showImagePreview(file) {
    if (!messageForm) return;

    let preview = document.getElementById(
        "messageImagePreview"
    );

    if (!preview) {
        preview = document.createElement("div");

        preview.id = "messageImagePreview";
        preview.className = "message-image-preview";

        // Insert image preview after reply preview, if present.
        const replyPreview = document.getElementById(
            "aurivaReplyPreview"
        );

        if (replyPreview && replyPreview.parentElement === messageForm) {
            replyPreview.insertAdjacentElement("afterend", preview);
        } else {
            messageForm.prepend(preview);
        }
    }

    preview.innerHTML = "";

    const image = document.createElement("img");

    image.alt = "Selected image preview";

    const imageUrl = URL.createObjectURL(file);

    image.src = imageUrl;

    image.onload = () => {
        URL.revokeObjectURL(imageUrl);
    };

    const removeButton = document.createElement("button");

    removeButton.type = "button";
    removeButton.className = "remove-message-image";
    removeButton.textContent = "×";
    removeButton.title = "Remove image";

    removeButton.addEventListener(
        "click",
        clearSelectedImage
    );

    preview.append(image, removeButton);

    preview.style.display = "flex";
}

function clearSelectedImage() {
    selectedImage = null;

    if (messageImageInput) {
        messageImageInput.value = "";
    }

    const preview = document.getElementById(
        "messageImagePreview"
    );

    if (preview) {
        preview.innerHTML = "";
        preview.style.display = "none";
    }
}

// ==========================================
// CONVERSATION SEARCH
// ==========================================

if (messageSearchInput) {
    messageSearchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);

        searchTimer = setTimeout(() => {
            renderConversations();
        }, 200);
    });
}

// ==========================================
// CHAT OPTIONS MENU
// ==========================================

function createChatOptionsMenu() {
    if (!activeChat) return;

    const header = activeChat.querySelector(".chat-header");

    if (!header) return;

    if (!chatOptionsButton || !header.contains(chatOptionsButton)) {
        return;
    }

    let wrapper = header.querySelector(
        ".auriva-chat-options-wrapper"
    );

    if (!wrapper) {
        wrapper = document.createElement("div");

        wrapper.className = "auriva-chat-options-wrapper";

        chatOptionsButton.parentElement.insertBefore(
            wrapper,
            chatOptionsButton
        );

        wrapper.appendChild(chatOptionsButton);
    }

    if (!chatOptionsMenu) {
        chatOptionsMenu = document.createElement("div");

        chatOptionsMenu.className = "auriva-chat-options-menu";
        chatOptionsMenu.hidden = true;

        wrapper.appendChild(chatOptionsMenu);
    }

    renderChatOptionsMenu();

    chatOptionsButton.onclick = event => {
        event.stopPropagation();

        if (chatOptionsMenu.hidden) {
            chatOptionsMenu.hidden = false;
        } else {
            closeChatOptionsMenu();
        }
    };
}

function renderChatOptionsMenu() {
    if (!chatOptionsMenu || !activeChatUserId) return;

    chatOptionsMenu.innerHTML = "";

    const options = [
        {
            label: isPinned(activeChatUserId)
                ? "Unpin Chat"
                : "Pin Chat",
            action: togglePinChat
        },
        {
            label: "Delete Chat",
            action: deleteActiveConversation,
            danger: true
        },
        {
            label: "Report User",
            action: reportActiveUser,
            danger: true
        },
        {
            label: isBlockedByMe
                ? "Unblock User"
                : "Block User",
            action: toggleBlockUser,
            danger: true
        }
    ];

    options.forEach(option => {
        const button = document.createElement("button");

        button.type = "button";
        button.textContent = option.label;

        if (option.danger) {
            button.classList.add("danger");
        }

        button.addEventListener("click", async event => {
            event.stopPropagation();

            closeChatOptionsMenu();

            await option.action();
        });

        chatOptionsMenu.appendChild(button);
    });
}

function closeChatOptionsMenu() {
    if (chatOptionsMenu) {
        chatOptionsMenu.hidden = true;
    }
}

document.addEventListener("click", event => {
    if (
        chatOptionsMenu &&
        !chatOptionsMenu.contains(event.target) &&
        event.target !== chatOptionsButton
    ) {
        closeChatOptionsMenu();
    }
});

// ==========================================
// MESSAGE ACTION MENU HELPERS
// ==========================================

function closeMessageActionMenus() {
    document.querySelectorAll(
        ".auriva-message-action-menu"
    ).forEach(menu => {
        menu.hidden = true;
    });

    openMessageMenu = null;
}
// ==========================================
// SMART MESSAGE MENU POSITION
// ==========================================
// ==========================================
// SMART MESSAGE MENU POSITION - FIXED
// ==========================================

function positionMessageActionMenu(menu, button) {
    if (!menu || !button || !chatMessages) return;

    const buttonRect = button.getBoundingClientRect();
    const chatRect = chatMessages.getBoundingClientRect();

    const gap = 8;
    const margin = 8;

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Keep menu inside chat panel.
    const availableWidth = chatRect.width - margin * 2;
    const menuWidth = Math.min(200, availableWidth);

    menu.style.position = "fixed";
    menu.style.width = `${menuWidth}px`;
    menu.style.maxWidth = `${availableWidth}px`;
    menu.style.maxHeight = "none";

    const menuHeight = menu.scrollHeight;

    const spaceBelow =
        viewportHeight - buttonRect.bottom - margin;

    const spaceAbove =
        buttonRect.top - margin;

    // Open upward when bottom space is insufficient.
    let top;

    if (
        spaceBelow < menuHeight + gap &&
        spaceAbove > spaceBelow
    ) {
        top = buttonRect.top - menuHeight - gap;
    } else {
        top = buttonRect.bottom + gap;
    }

    // Keep menu inside the chat panel horizontally.
    const minLeft = Math.max(
        margin,
        chatRect.left + margin
    );

    const maxLeft = Math.min(
        viewportWidth - menuWidth - margin,
        chatRect.right - menuWidth - margin
    );

    let left = buttonRect.right - menuWidth;

    left = Math.max(
        minLeft,
        Math.min(left, maxLeft)
    );

    // Keep menu inside viewport vertically.
    const maxTop = viewportHeight - menuHeight - margin;

    top = Math.max(
        margin,
        Math.min(top, maxTop)
    );

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;

    menu.style.right = "auto";
    menu.style.bottom = "auto";

    menu.style.zIndex = "999999";
    menu.style.overflowY = "auto";
}
document.addEventListener("click", event => {
    if (!event.target.closest(".auriva-message-actions")) {
        closeMessageActionMenus();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeMessageActionMenus();

        if (selectedReplyMessage) {
            clearReplySelection();
        }
    }
});

// ==========================================
// PIN / UNPIN CHAT
// ==========================================

async function togglePinChat() {
    if (!activeChatUserId) return;

    const userId = activeChatUserId;

    const currentlyPinned = isPinned(userId);

    try {
        if (currentlyPinned) {
            await apiRequest(
                `${API_BASE_URL}/messages/pin/${encodeURIComponent(userId)}`,
                { method: "DELETE" }
            );

            pinnedChats = pinnedChats.filter(
                id => id !== userId
            );

            alert("Chat unpinned successfully.");

        } else {
            const data = await apiRequest(
                `${API_BASE_URL}/messages/pin/${encodeURIComponent(userId)}`,
                { method: "POST" }
            );

            pinnedChats = (data.pinnedChats || []).map(String);

            alert("Chat pinned successfully.");
        }

        renderChatOptionsMenu();

        await loadConversations();

    } catch (error) {
        console.error("Pin chat error:", error);

        if (error.code === "PIN_LIMIT_REACHED") {
            alert(
                "You can pin only 3 chats. Please unpin one of your existing pinned chats first."
            );
        } else {
            alert(error.message);
        }
    }
}

// ==========================================
// DELETE ACTIVE CONVERSATION
// ==========================================

async function deleteActiveConversation() {
    if (!activeChatUserId) return;

    const userId = activeChatUserId;

    const confirmed = confirm(
        "Delete this conversation from your inbox? The other user will still have their messages."
    );

    if (!confirmed) return;

    try {
        const data = await apiRequest(
            `${API_BASE_URL}/messages/conversation/${encodeURIComponent(userId)}`,
            { method: "DELETE" }
        );

        pinnedChats = pinnedChats.filter(
            id => id !== userId
        );

        closeActiveChat();

        await loadConversations();

        alert(data.message || "Conversation deleted successfully.");

    } catch (error) {
        console.error("Delete chat error:", error);

        alert(error.message);
    }
}

// ==========================================
// BLOCK / UNBLOCK USER
// ==========================================

async function toggleBlockUser() {
    if (!activeChatUserId) return;

    const userId = activeChatUserId;

    if (isBlockedByMe) {
        const confirmed = confirm("Unblock this user?");

        if (!confirmed) return;

        try {
            await apiRequest(
                `${API_BASE_URL}/messages/block/${encodeURIComponent(userId)}`,
                { method: "DELETE" }
            );

            isBlockedByMe = false;

            updateMessageInputState();
            renderChatOptionsMenu();

            alert("User unblocked successfully.");

        } catch (error) {
            console.error("Unblock user error:", error);

            alert(error.message);
        }

        return;
    }

    const confirmed = confirm(
        "Block this user? You will not be able to send messages to each other."
    );

    if (!confirmed) return;

    try {
        await apiRequest(
            `${API_BASE_URL}/messages/block/${encodeURIComponent(userId)}`,
            { method: "POST" }
        );

        isBlockedByMe = true;

        pinnedChats = pinnedChats.filter(
            id => id !== userId
        );

        clearReplySelection();

        updateMessageInputState();
        renderChatOptionsMenu();

        await loadConversations();

        alert("User blocked successfully.");

    } catch (error) {
        console.error("Block user error:", error);

        alert(error.message);
    }
}

// ==========================================
// REPORT USER
// ==========================================

async function reportActiveUser() {
    if (!activeChatUserId) return;

    const reason = prompt(
        "Why are you reporting this user?\n\nExamples: Spam, Harassment, Fake account, Inappropriate content."
    );

    if (reason === null) return;

    if (!reason.trim()) {
        alert("Please enter a report reason.");
        return;
    }

    const details = prompt(
        "Additional details (optional):"
    );

    if (details === null) return;

    try {
        const data = await apiRequest(
            `${API_BASE_URL}/messages/report/${encodeURIComponent(activeChatUserId)}`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    reason: reason.trim(),
                    details: details.trim()
                })
            }
        );

        alert(data.message || "Report submitted successfully.");

    } catch (error) {
        console.error("Report user error:", error);

        alert(error.message);
    }
}

// ==========================================
// COPY MESSAGE
// ==========================================

async function copyMessage(message) {
    if (!message.text) {
        alert("This message has no text to copy.");
        return;
    }

    try {
        await navigator.clipboard.writeText(message.text);

        alert("Message copied.");

    } catch (error) {
        console.error("Copy message error:", error);

        alert("Could not copy this message.");
    }
}

// ==========================================
// PIN / UNPIN INDIVIDUAL MESSAGE
// ==========================================

async function togglePinMessage(messageId, message) {
    if (!messageId) {
        alert("Message ID is missing.");
        return;
    }

    const currentlyPinned = Boolean(message.isPinned);

    try {
        const data = await apiRequest(
            `${API_BASE_URL}/messages/message/${encodeURIComponent(messageId)}/pin`,
            {
                method: currentlyPinned ? "DELETE" : "POST"
            }
        );

        await loadMessages(activeChatUserId);

        if (!currentlyPinned) {
            // Backend should reject pin number 4.
            if (data.pinnedMessageCount > 3) {
                console.warn("Unexpected pinned message count.");
            }
        }

    } catch (error) {
        console.error("Pin message error:", error);

        if (
            error.code === "MESSAGE_PIN_LIMIT_REACHED"
        ) {
            alert(
                "You can pin maximum 3 messages in this conversation. Unpin one message first."
            );
        } else {
            alert(error.message);
        }
    }
}

// ==========================================
// DELETE MESSAGE FOR ME
// ==========================================

async function deleteMessageForMe(messageId) {
    if (!messageId) return;

    if (!confirm("Delete this message for you?")) return;

    try {
        await apiRequest(
            `${API_BASE_URL}/messages/message/${encodeURIComponent(messageId)}/me`,
            { method: "DELETE" }
        );

        await loadMessages(activeChatUserId);

        await loadConversations();

    } catch (error) {
        console.error("Delete for me error:", error);

        alert(error.message);
    }
}

// ==========================================
// DELETE MESSAGE FOR EVERYONE
// ==========================================

async function deleteMessageForEveryone(messageId) {
    if (!messageId) return;

    const confirmed = confirm(
        "Delete this message for everyone? This cannot be undone."
    );

    if (!confirmed) return;

    try {
        await apiRequest(
            `${API_BASE_URL}/messages/message/${encodeURIComponent(messageId)}/everyone`,
            { method: "DELETE" }
        );

        await loadMessages(activeChatUserId);

        await loadConversations();

    } catch (error) {
        console.error("Delete for everyone error:", error);

        alert(error.message);
    }
}

// ==========================================
// FORWARD MESSAGE
// ==========================================

async function forwardMessage(messageId) {
    if (!messageId) return;

    const receiverId = prompt(
        "Enter the recipient's user ID to forward this message:"
    );

    if (receiverId === null || !receiverId.trim()) return;

    try {
        const data = await apiRequest(
            `${API_BASE_URL}/messages/forward/${encodeURIComponent(messageId)}`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    receiverId: receiverId.trim()
                })
            }
        );

        alert(data.message || "Message forwarded successfully.");

        await loadConversations();

    } catch (error) {
        console.error("Forward message error:", error);

        alert(error.message);
    }
}

// ==========================================
// MOBILE CHAT BACK BUTTON
// ==========================================

function createMobileBackButton() {
    if (!activeChat) return;

    const chatHeader = activeChat.querySelector(
        ".chat-header"
    );

    if (!chatHeader) return;

    if (
        chatHeader.querySelector(".messages-mobile-back")
    ) {
        return;
    }

    const backButton = document.createElement("button");

    backButton.type = "button";
    backButton.className = "messages-mobile-back";
    backButton.textContent = "‹";

    backButton.setAttribute(
        "aria-label",
        "Back to conversations"
    );

    backButton.addEventListener("click", () => {
        closeActiveChat();
        messageInput?.blur();
    });

    chatHeader.prepend(backButton);
}

// ==========================================
// NEW MESSAGE MODAL
// ==========================================

function openNewMessageModal() {
    if (!newMessageModal) {
        console.error("New Message modal not found.");
        return;
    }

    newMessageModal.hidden = false;
    newMessageModal.style.display = "flex";
    newMessageModal.classList.add("active");

    if (newMessageSearch) {
        newMessageSearch.value = "";
    }

    if (newMessageUsers) {
        newMessageUsers.innerHTML = "";

        const hint = document.createElement("p");

        hint.className = "messages-empty";
        hint.textContent = "Search for a name or username.";

        newMessageUsers.appendChild(hint);
    }

    setTimeout(() => {
        newMessageSearch?.focus();
    }, 100);
}

function closeMessageModal() {
    if (!newMessageModal) return;

    newMessageModal.classList.remove("active");
    newMessageModal.style.display = "none";
    newMessageModal.hidden = true;
}

if (newMessageButton) {
    newMessageButton.addEventListener(
        "click",
        openNewMessageModal
    );
}

if (startNewMessageButton) {
    startNewMessageButton.addEventListener(
        "click",
        openNewMessageModal
    );
}

if (closeNewMessageModal) {
    closeNewMessageModal.addEventListener(
        "click",
        closeMessageModal
    );
}

if (newMessageModal) {
    newMessageModal.addEventListener("click", event => {
        if (
            event.target === newMessageModal ||
            event.target.classList.contains("new-message-overlay")
        ) {
            closeMessageModal();
        }
    });
}

// ==========================================
// USER SEARCH
// ==========================================

async function searchUsers(query) {
    if (!newMessageUsers) return;

    if (query.length < 2) {
        newMessageUsers.innerHTML = "";

        const hint = document.createElement("p");

        hint.className = "messages-empty";
        hint.textContent = "Type at least 2 characters to search.";

        newMessageUsers.appendChild(hint);

        return;
    }

    newMessageUsers.innerHTML = "";

    const loading = document.createElement("p");

    loading.className = "messages-empty";
    loading.textContent = "Searching users...";

    newMessageUsers.appendChild(loading);

    try {
        const data = await apiRequest(
            `${API_BASE_URL}/users/search?q=${encodeURIComponent(query)}`
        );

        if (
            newMessageSearch &&
            newMessageSearch.value.trim() !== query
        ) {
            return;
        }

        renderSearchUsers(data.users || []);

    } catch (error) {
        console.error("User search error:", error);

        showError(newMessageUsers, error.message);
    }
}

// ==========================================
// RENDER SEARCH RESULTS
// ==========================================

function renderSearchUsers(users) {
    if (!newMessageUsers) return;

    newMessageUsers.innerHTML = "";

    if (users.length === 0) {
        const empty = document.createElement("p");

        empty.className = "messages-empty";
        empty.textContent = "No users found.";

        newMessageUsers.appendChild(empty);

        return;
    }

    users.forEach(user => {
        const item = document.createElement("div");

        item.className = "new-message-user";

        item.addEventListener("click", async () => {
            closeMessageModal();

            await openChat(user);
        });

        item.appendChild(
            createAvatar(user, "new-message-avatar")
        );

        const details = document.createElement("div");

        details.className = "new-message-user-details";

        const name = document.createElement("h4");

        name.textContent = user.name || user.username || "User";

        const username = document.createElement("p");

        username.textContent = user.username
            ? `@${user.username}`
            : "";

        details.append(name, username);

        item.appendChild(details);

        newMessageUsers.appendChild(item);
    });
}

if (newMessageSearch) {
    newMessageSearch.addEventListener("input", () => {
        clearTimeout(newUserSearchTimer);

        const query = newMessageSearch.value.trim();

        newUserSearchTimer = setTimeout(() => {
            searchUsers(query);
        }, 350);
    });
}

// ==========================================
// MOBILE VIEWPORT / KEYBOARD FIX
// ==========================================

function adjustMobileChatViewport() {
    if (!messagesChat || !activeChat) return;

    if (window.innerWidth > 768) return;

    if (!messagesChat.classList.contains("mobile-chat-open")) {
        return;
    }

    const viewport = window.visualViewport;

    if (!viewport) return;

    messagesChat.style.position = "fixed";
    messagesChat.style.left = "0";
    messagesChat.style.right = "0";
    messagesChat.style.top = `${viewport.offsetTop}px`;
    messagesChat.style.bottom = "auto";
    messagesChat.style.height = `${viewport.height}px`;

    messagesChat.style.overflow = "hidden";

    activeChat.style.height = "100%";
    activeChat.style.minHeight = "0";

    if (chatMessages) {
        chatMessages.style.minHeight = "0";
        chatMessages.style.overflowY = "auto";
    }
}

function resetMobileChatViewport() {
    if (!messagesChat) return;

    messagesChat.style.position = "";
    messagesChat.style.left = "";
    messagesChat.style.right = "";
    messagesChat.style.top = "";
    messagesChat.style.bottom = "";
    messagesChat.style.height = "";
    messagesChat.style.overflow = "";

    if (activeChat) {
        activeChat.style.height = "";
        activeChat.style.minHeight = "";
    }

    if (chatMessages) {
        chatMessages.style.minHeight = "";
        chatMessages.style.overflowY = "";
    }
}

if (window.visualViewport) {
    window.visualViewport.addEventListener(
        "resize",
        adjustMobileChatViewport
    );

    window.visualViewport.addEventListener(
        "scroll",
        adjustMobileChatViewport
    );
}

window.addEventListener("resize", () => {
    if (window.innerWidth > 768) {
        resetMobileChatViewport();
    } else {
        adjustMobileChatViewport();
    }
});

if (messageInput) {
    messageInput.addEventListener("focus", () => {
        setTimeout(() => {
            adjustMobileChatViewport();
            scrollChatToBottom();
        }, 250);
    });

    messageInput.addEventListener("blur", () => {
        setTimeout(() => {
            if (window.innerWidth <= 768) {
                adjustMobileChatViewport();
            }
        }, 250);
    });
}

// ==========================================
// KEYBOARD SUPPORT
// ==========================================

if (messageInput) {
    messageInput.addEventListener("keydown", event => {
        if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.isComposing
        ) {
            event.preventDefault();

            messageForm?.requestSubmit();
        }
    });
}

// ==========================================
// AUTOMATIC MESSAGE REFRESH
// ==========================================

refreshTimer = setInterval(() => {
    if (document.hidden || !token) return;

    loadConversations();

    if (activeChatUserId) {
        loadMessages(activeChatUserId, true);
    }
}, 5000);

// ==========================================
// INITIALIZE MESSAGES
// ==========================================

async function initializeMessages() {
    if (!token) return;

    injectMessagesFeatureStyles();

    createSelectionToolbar();
    createReplyPreview();

    if (activeChat) {
        activeChat.hidden = true;
        activeChat.style.display = "none";
    }

    if (emptyChatState) {
        emptyChatState.hidden = false;
        emptyChatState.style.display = "flex";
    }

    if (newMessageModal) {
        newMessageModal.hidden = true;
        newMessageModal.style.display = "none";
    }

    await loadConversations();
}

initializeMessages();
