
const API_BASE_URL = "http://localhost:5000/api";
const SERVER_URL = "http://localhost:5000";

// ==========================================
// DOM ELEMENTS
// ==========================================

const loadingState = document.getElementById("loadingState");
const errorState = document.getElementById("errorState");
const profileContent = document.getElementById("profileContent");

const profileImage = document.getElementById("profileImage");
const avatarFallback = document.getElementById("avatarFallback");

const profileName = document.getElementById("profileName");
const profileUsername = document.getElementById("profileUsername");
const profileBio = document.getElementById("profileBio");
const profileEmail = document.getElementById("profileEmail");

const followersCount = document.getElementById("followersCount");
const followingCount = document.getElementById("followingCount");

const editProfileBtn = document.getElementById("editProfileBtn");
const editProfileSection = document.getElementById("editProfileSection");
const editProfileForm = document.getElementById("editProfileForm");

const editName = document.getElementById("editName");
const editUsername = document.getElementById("editUsername");
const editBio = document.getElementById("editBio");

const bioCount = document.getElementById("bioCount");
const saveProfileBtn = document.getElementById("saveProfileBtn");

const profilePictureInput = document.getElementById("profilePictureInput");
const messageBox = document.getElementById("messageBox");

// POSTS
const myPostsCount = document.getElementById("myPostsCount");
const postsLoading = document.getElementById("postsLoading");
const postsError = document.getElementById("postsError");
const emptyPosts = document.getElementById("emptyPosts");
const postsGrid = document.getElementById("postsGrid");

// REELS
const reelsGrid =
    document.getElementById("reelsGrid") ||
    document.getElementById("profileReelsGrid");

const reelsLoading = document.getElementById("reelsLoading");
const reelsError = document.getElementById("reelsError");
const emptyReels = document.getElementById("emptyReels");
const myReelsCount = document.getElementById("myReelsCount");

// SAVED
const savedGrid =
    document.getElementById("savedPostsGrid") ||
    document.getElementById("savedGrid");

const savedLoading = document.getElementById("savedLoading");
const savedError = document.getElementById("savedError");
const emptySaved = document.getElementById("emptySaved");
const savedPostsCount = document.getElementById("savedPostsCount");

// POST MODAL
const postModal = document.getElementById("postModal");
const postModalOverlay = document.getElementById("postModalOverlay");
const postModalBody = document.getElementById("postModalBody");
const closePostModalBtn = document.getElementById("closePostModal");

// ==========================================
// GLOBAL VARIABLES
// ==========================================

let currentUser = null;

let myPosts = [];
let myReels = [];

let savedPosts = [];
let savedReels = [];
let savedLoaded = false;
let activePostId = null;
let activeReelId = null;
let activeProfileTab = "posts";

let reelModal = null;
let reelModalBody = null;

// ==========================================
// AUTHENTICATION
// ==========================================

function getToken() {
    return localStorage.getItem("aurivaToken");
}

function checkAuthentication() {
    if (!getToken()) {
        window.location.replace("index.html");
        return false;
    }

    return true;
}

// ==========================================
// HTML SECURITY
// ==========================================

function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, (char) => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[char];
    });
}

// ==========================================
// IMAGE URL
// ==========================================

function getImageURL(imagePath) {
    if (!imagePath) return "";

    if (
        imagePath.startsWith("http://") ||
        imagePath.startsWith("https://")
    ) {
        return imagePath;
    }

    return `${SERVER_URL}${imagePath.startsWith("/") ? "" : "/"}${imagePath}`;
}

// ==========================================
// USER AVATAR HTML
// ==========================================

function getAvatarHTML(user, className = "post-comment-avatar") {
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
// API REQUEST
// ==========================================

async function apiRequest(endpoint, options = {}) {
    const url = `${API_BASE_URL}${endpoint}`;

    const response = await fetch(url, {
        ...options,
        headers: {
            Authorization: `Bearer ${getToken()}`,
            ...(options.headers || {})
        }
    });

    const responseText = await response.text();

    let result;

    try {
        result = JSON.parse(responseText);
    } catch (error) {
        console.error("Invalid API Response:", {
            url,
            status: response.status,
            statusText: response.statusText,
            response: responseText.substring(0, 1000)
        });

        throw new Error(
            `Server returned non-JSON response (${response.status}). Check Console.`
        );
    }

    if (response.status === 401) {
        localStorage.removeItem("aurivaToken");
        localStorage.removeItem("aurivaUser");

        window.location.replace("index.html");

        throw new Error("Session expired. Please login again.");
    }

    if (!response.ok || !result.success) {
        throw new Error(
            result.message || `Request failed (${response.status}).`
        );
    }

    return result;
}

// ==========================================
// PROFILE TAB SYSTEM
// ==========================================

function getProfileTabButtons() {
    return document.querySelectorAll(
        "[data-profile-tab], .profile-tab-btn"
    );
}

function getProfileTabPanels() {
    return document.querySelectorAll(
        "[data-profile-panel], .profile-tab-panel"
    );
}

function switchProfileTab(tabName) {
    const validTabs = ["posts", "reels", "saved"];

    if (!validTabs.includes(tabName)) return;

    activeProfileTab = tabName;

    getProfileTabButtons().forEach((button) => {
        const buttonTab =
            button.dataset.profileTab ||
            button.dataset.tab;

        const active = buttonTab === tabName;

        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
    });

    getProfileTabPanels().forEach((panel) => {
        const panelTab =
            panel.dataset.profilePanel ||
            panel.dataset.tabPanel;

        panel.hidden = panelTab !== tabName;
        panel.classList.toggle("active", panelTab === tabName);
    });

    if (tabName === "posts" && myPosts.length === 0) {
        loadMyPosts();
    }

    if (tabName === "reels" && myReels.length === 0) {
        loadMyReels();
    }

    if (tabName === "saved" && !savedLoaded) {
    loadSavedPosts();
}
}

getProfileTabButtons().forEach((button) => {
    button.addEventListener("click", () => {
        const tabName =
            button.dataset.profileTab ||
            button.dataset.tab;

        switchProfileTab(tabName);
    });
});

// ==========================================
// LOAD PROFILE
// ==========================================

async function loadProfile() {
    if (!checkAuthentication()) return;

    try {
        const result = await apiRequest("/users/profile");

        currentUser = result.user;

        displayProfile(currentUser);

        loadingState.hidden = true;
        errorState.hidden = true;
        profileContent.hidden = false;

        await loadMyPosts();

        switchProfileTab("posts");

    } catch (error) {
        loadingState.hidden = true;
        errorState.textContent = error.message;
        errorState.hidden = false;
    }
}

// ==========================================
// DISPLAY PROFILE
// ==========================================

function displayProfile(user) {
    profileName.textContent = user.name || "AURIVA User";
    profileUsername.textContent = `@${user.username || "username"}`;

    profileBio.textContent = user.bio || "No bio added yet.";
    profileEmail.textContent = user.email || "";

    followersCount.textContent = user.followers ?? 0;
    followingCount.textContent = user.following ?? 0;

    if (user.profilePicture) {
        profileImage.src = getImageURL(user.profilePicture);
        profileImage.hidden = false;
        avatarFallback.hidden = true;

        profileImage.onerror = () => {
            profileImage.hidden = true;
            avatarFallback.hidden = false;
        };
    } else {
        profileImage.hidden = true;
        avatarFallback.hidden = false;
    }

    avatarFallback.textContent =
        (user.name || "A").charAt(0).toUpperCase();

    localStorage.setItem("aurivaUser", JSON.stringify(user));
}

// ==========================================
// EDIT PROFILE
// ==========================================

function openEditProfile() {
    if (!currentUser) return;

    clearMessage();

    editName.value = currentUser.name || "";
    editUsername.value = currentUser.username || "";
    editBio.value = currentUser.bio || "";

    updateBioCount();

    editProfileSection.hidden = false;

    editProfileSection.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

function closeEditProfile() {
    editProfileSection.hidden = true;
    clearMessage();
}

if (editProfileBtn) {
    editProfileBtn.addEventListener("click", openEditProfile);
}

document.getElementById("closeEditBtn")?.addEventListener(
    "click",
    closeEditProfile
);

document.getElementById("cancelEditBtn")?.addEventListener(
    "click",
    closeEditProfile
);

// ==========================================
// BIO CHARACTER COUNT
// ==========================================

function updateBioCount() {
    if (bioCount && editBio) {
        bioCount.textContent = editBio.value.length;
    }
}

if (editBio) {
    editBio.addEventListener("input", updateBioCount);
}

// ==========================================
// UPDATE PROFILE
// ==========================================

if (editProfileForm) {
    editProfileForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        clearMessage();

        const name = editName.value.trim();
        const username = editUsername.value.trim();
        const bio = editBio.value.trim();

        if (!name || !username) {
            showMessage("Name and username are required.");
            return;
        }

        if (username.length < 3 || username.length > 20) {
            showMessage("Username must be 3-20 characters.");
            return;
        }

        if (!/^[a-zA-Z0-9_]+$/.test(username)) {
            showMessage(
                "Username can contain only letters, numbers and underscores."
            );
            return;
        }

        if (bio.length > 160) {
            showMessage("Bio cannot exceed 160 characters.");
            return;
        }

        saveProfileBtn.disabled = true;
        saveProfileBtn.textContent = "Saving...";

        try {
            const result = await apiRequest("/users/profile", {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name,
                    username,
                    bio
                })
            });

            currentUser = {
                ...currentUser,
                ...result.user
            };

            displayProfile(currentUser);
            closeEditProfile();

            showMessage("Profile updated successfully!", "success");

        } catch (error) {
            showMessage(error.message);

        } finally {
            saveProfileBtn.disabled = false;
            saveProfileBtn.textContent = "Save Changes →";
        }
    });
}

// ==========================================
// UPLOAD PROFILE PICTURE
// ==========================================

if (profilePictureInput) {
    profilePictureInput.addEventListener("change", async () => {
        const file = profilePictureInput.files[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            showMessage("Only JPG, PNG and WEBP images are allowed.");
            profilePictureInput.value = "";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            showMessage("Image size cannot exceed 5 MB.");
            profilePictureInput.value = "";
            return;
        }

        clearMessage();

        const formData = new FormData();
        formData.append("profilePicture", file);

        try {
            const result = await apiRequest("/users/profile-picture", {
                method: "POST",
                body: formData
            });

            currentUser.profilePicture = result.profilePicture;

            displayProfile(currentUser);

            showMessage(
                "Profile picture updated successfully!",
                "success"
            );

        } catch (error) {
            showMessage(error.message);

        } finally {
            profilePictureInput.value = "";
        }
    });
}

// ==========================================
// LOAD MY POSTS
// ==========================================

async function loadMyPosts() {
    if (!postsGrid) return;

    postsLoading.hidden = false;
    postsError.hidden = true;
    emptyPosts.hidden = true;

    postsGrid.innerHTML = "";

    try {
        const result = await apiRequest("/posts/my-posts");

myPosts = result.posts || [];

renderMyPosts();

// Open post from notification if postId exists
await openPostFromNotification();
    } catch (error) {
        postsError.textContent = error.message;
        postsError.hidden = false;

    } finally {
        postsLoading.hidden = true;
    }
}

// ==========================================
// OPEN POST FROM NOTIFICATION
// ==========================================


// ==========================================
// OPEN POST FROM NOTIFICATION
// ==========================================

async function openPostFromNotification() {
    const params = new URLSearchParams(window.location.search);
    const postId = params.get("postId");

    if (!postId) return;

    try {
        // First search in own posts
        let sourcePosts = myPosts;

        let post = sourcePosts.find(
            item => String(item._id) === String(postId)
        );

        // If not found, search all posts
        if (!post) {
            const result = await apiRequest("/posts");

            sourcePosts = result.posts || [];

            post = sourcePosts.find(
                item => String(item._id) === String(postId)
            );
        }

        if (!post) {
            showMessage("This post is no longer available.");
            return;
        }

        // Open the existing Profile Post Details Modal
        await openPostModal(postId, sourcePosts);

    } catch (error) {
        console.error("Open Notification Post Error:", error);
        showMessage(error.message);
    } finally {
        // Remove postId from URL
        window.history.replaceState(
            {},
            document.title,
            window.location.pathname
        );
    }
}

// ==========================================
// RENDER MY POSTS
// ==========================================

function renderMyPosts() {
    if (!postsGrid) return;

    postsGrid.innerHTML = "";

    if (myPostsCount) {
        myPostsCount.textContent = myPosts.length;
    }

    if (myPosts.length === 0) {
        if (emptyPosts) emptyPosts.hidden = false;
        return;
    }

    if (emptyPosts) emptyPosts.hidden = true;

    myPosts.forEach((post) => {
        const card = document.createElement("div");

        card.className = "post-card";
        card.setAttribute("role", "button");
        card.setAttribute("tabindex", "0");

        const likes = Array.isArray(post.likes)
            ? post.likes.length
            : 0;

        const comments = Array.isArray(post.comments)
            ? post.comments.length
            : 0;

        const caption = escapeHTML(post.caption || "");
        const image = post.image ? getImageURL(post.image) : "";

        if (image) {
            card.innerHTML = `
                <img
                    src="${escapeHTML(image)}"
                    alt="Post image"
                    class="post-card-image"
                    loading="lazy"
                >

                <div class="post-card-overlay">
                    <span class="post-overlay-stat">♥ ${likes}</span>
                    <span class="post-overlay-stat">☁ ${comments}</span>
                </div>
            `;
        } else {
            card.innerHTML = `
                <div class="post-text-preview">
                    <p>${caption || "No caption"}</p>
                </div>

                <div class="post-card-overlay">
                    <span class="post-overlay-stat">♥ ${likes}</span>
                    <span class="post-overlay-stat">☁ ${comments}</span>
                </div>
            `;
        }

        card.addEventListener("click", () => {
            openPostModal(post._id, myPosts);
        });

        card.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openPostModal(post._id, myPosts);
            }
        });

        postsGrid.appendChild(card);
    });
}

// ==========================================
// LOAD MY REELS
// ==========================================

async function loadMyReels() {
    if (!reelsGrid) return;

    if (!currentUser?._id && !currentUser?.id) {
        if (reelsError) {
            reelsError.textContent = "Unable to identify your account.";
            reelsError.hidden = false;
        }
        return;
    }

    const userId = currentUser._id || currentUser.id;

    if (reelsLoading) reelsLoading.hidden = false;
    if (reelsError) reelsError.hidden = true;
    if (emptyReels) emptyReels.hidden = true;

    reelsGrid.innerHTML = "";

    try {
        const result = await apiRequest(
            `/reels/user/${encodeURIComponent(userId)}`
        );

        myReels = result.reels || [];

        renderMyReels();

    } catch (error) {
        if (reelsError) {
            reelsError.textContent = error.message;
            reelsError.hidden = false;
        }

    } finally {
        if (reelsLoading) reelsLoading.hidden = true;
    }
}

// ==========================================
// RENDER MY REELS
// ==========================================

function renderMyReels() {
    if (!reelsGrid) return;

    reelsGrid.innerHTML = "";

    if (myReelsCount) {
        myReelsCount.textContent = myReels.length;
    }

    if (myReels.length === 0) {
        if (emptyReels) emptyReels.hidden = false;
        return;
    }

    if (emptyReels) emptyReels.hidden = true;

    myReels.forEach((reel) => {
        const card = document.createElement("div");

        card.className = "reel-card";
        card.setAttribute("role", "button");
        card.setAttribute("tabindex", "0");
        card.setAttribute("aria-label", "Open reel details");

        const videoPath = reel.video
            ? getImageURL(reel.video)
            : "";

        const likes = Array.isArray(reel.likes)
            ? reel.likes.length
            : 0;

        const comments = Array.isArray(reel.comments)
            ? reel.comments.length
            : 0;

        card.innerHTML = `
            <video
                class="reel-card-video"
                src="${escapeHTML(videoPath)}"
                muted
                playsinline
                preload="metadata"
            ></video>

            <div class="reel-card-overlay">
                <span>▶ ${Number(reel.views || 0)}</span>
                <span>♥ ${likes}</span>
                <span>☁ ${comments}</span>
            </div>

            <div class="reel-card-caption">
                ${escapeHTML(reel.caption || "")}
            </div>
        `;

        const video = card.querySelector("video");

        card.addEventListener("mouseenter", () => {
            video?.play().catch(() => {});
        });

        card.addEventListener("mouseleave", () => {
            if (video) {
                video.pause();
                video.currentTime = 0;
            }
        });

        card.addEventListener("click", () => {
            openReelModal(reel._id);
        });

        card.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openReelModal(reel._id);
            }
        });

        reelsGrid.appendChild(card);
    });
}

// ==========================================
// REEL DETAIL MODAL - CREATE
// ==========================================

function createReelModal() {
    if (document.getElementById("reelDetailModal")) {
        reelModal = document.getElementById("reelDetailModal");
        reelModalBody = document.getElementById("reelModalBody");
        return;
    }

    const styles = document.createElement("style");

    styles.id = "reelModalStyles";

    styles.textContent = `
        #reelDetailModal {
            position: fixed;
            inset: 0;
            z-index: 10000;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 25px;
        }

        #reelDetailModal[hidden] {
            display: none !important;
        }

        .reel-modal-overlay {
            position: absolute;
            inset: 0;
            background: rgba(0, 0, 0, 0.88);
            backdrop-filter: blur(8px);
        }

        .reel-modal-container {
            position: relative;
            z-index: 1;
            width: min(1100px, 100%);
            height: min(760px, 90vh);
            display: grid;
            grid-template-columns: 1.1fr 0.9fr;
            overflow: hidden;
            border-radius: 18px;
            background: #111;
            border: 1px solid rgba(212, 175, 55, 0.25);
            box-shadow: 0 20px 70px rgba(0,0,0,0.5);
        }

        .reel-modal-video-section {
            min-width: 0;
            min-height: 0;
            background: #050505;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .reel-modal-video {
            width: 100%;
            height: 100%;
            object-fit: contain;
            background: #050505;
        }

        .reel-modal-details {
            min-width: 0;
            min-height: 0;
            display: flex;
            flex-direction: column;
            color: #eee;
            background: #111;
        }

        .reel-modal-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 18px;
            border-bottom: 1px solid rgba(255,255,255,0.1);
        }

        .reel-modal-heading {
            color: #d4af37;
            font-size: 16px;
            font-weight: 600;
            letter-spacing: 1px;
        }

        .reel-modal-close {
            border: none;
            background: transparent;
            color: #d4af37;
            font-size: 28px;
            cursor: pointer;
            line-height: 1;
        }

        .reel-modal-scroll {
            flex: 1;
            min-height: 0;
            overflow-y: auto;
            padding: 18px;
        }

        .reel-modal-creator {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 16px;
        }

        .reel-modal-avatar,
        .reel-liked-avatar {
            width: 42px;
            height: 42px;
            border-radius: 50%;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            background: #292929;
            color: #d4af37;
        }

        .reel-modal-avatar img,
        .reel-liked-avatar img {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }

        .reel-modal-creator-info strong {
            display: block;
            color: #fff;
        }

        .reel-modal-creator-info span {
            display: block;
            margin-top: 3px;
            color: #aaa;
            font-size: 12px;
        }

        .reel-modal-caption {
            color: #eee;
            font-size: 14px;
            line-height: 1.7;
            margin-bottom: 14px;
            overflow-wrap: anywhere;
        }

        .reel-modal-date {
            color: #888;
            font-size: 12px;
            margin-bottom: 18px;
        }

        .reel-modal-stats {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 8px;
            margin-bottom: 22px;
        }

        .reel-modal-stat {
            padding: 12px 6px;
            border-radius: 9px;
            background: #1b1b1b;
            text-align: center;
        }

        .reel-modal-stat strong {
            display: block;
            color: #d4af37;
            font-size: 18px;
        }

        .reel-modal-stat span {
            display: block;
            color: #aaa;
            font-size: 11px;
            margin-top: 4px;
        }

        .reel-modal-section {
            margin-top: 22px;
        }

        .reel-modal-section h3 {
            color: #d4af37;
            font-size: 14px;
            margin: 0 0 14px;
        }

        .reel-liked-list {
            display: flex;
            flex-direction: column;
            gap: 12px;
        }

        .reel-liked-user {
            display: flex;
            align-items: center;
            gap: 10px;
        }

        .reel-liked-info strong {
            display: block;
            color: #eee;
            font-size: 13px;
        }

        .reel-liked-info span {
            color: #999;
            font-size: 12px;
        }

        .reel-modal-empty {
            color: #888;
            font-size: 13px;
        }

        .reel-modal-comment-form {
            display: flex;
            gap: 8px;
            margin-top: 18px;
        }

        .reel-modal-comment-form input,
        .reel-modal-reply-form input {
            flex: 1;
            min-width: 0;
            padding: 11px 12px;
            border: 1px solid #333;
            border-radius: 7px;
            outline: none;
            color: #fff;
            background: #1b1b1b;
        }

        .reel-modal-comment-form button,
        .reel-modal-reply-form button {
            padding: 10px 14px;
            border: none;
            border-radius: 7px;
            color: #111;
            background: #d4af37;
            font-weight: 600;
            cursor: pointer;
        }

        .reel-modal-comment-form button:disabled,
        .reel-modal-reply-form button:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }

        #reelModalComments .post-detail-comment {
            padding: 12px 0;
            border-bottom: 1px solid rgba(255,255,255,0.08);
        }

        #reelModalComments .post-comment-content p,
        #reelModalComments .post-reply-content p {
            color: #ddd;
            overflow-wrap: anywhere;
        }

        #reelModalComments .post-comment-content strong,
        #reelModalComments .post-reply-content strong {
            color: #d4af37;
        }

        #reelModalComments .post-comment-content small,
        #reelModalComments .post-reply-content small {
            color: #888;
        }

        #reelModalComments .post-reply-toggle {
            color: #d4af37;
            background: transparent;
            border: none;
            cursor: pointer;
            margin-left: 8px;
        }

        #reelModalComments .post-reply-form {
            display: flex;
            gap: 7px;
            margin-top: 10px;
        }

        #reelModalComments .post-reply-form[hidden] {
            display: none !important;
        }

        #reelModalComments .post-replies-list {
            margin-left: 35px;
            margin-top: 10px;
        }

        #reelModalComments .post-reply-item {
            display: flex;
            gap: 8px;
            margin-top: 10px;
        }

        @media(max-width: 760px) {
            #reelDetailModal {
                padding: 10px;
            }

            .reel-modal-container {
                width: 100%;
                height: 94vh;
                grid-template-columns: 1fr;
                grid-template-rows: minmax(220px, 42%) minmax(0, 1fr);
            }

            .reel-modal-video-section {
                min-height: 0;
            }

            .reel-modal-video {
                max-height: 100%;
            }

            .reel-modal-header {
                padding: 12px 16px;
            }

            .reel-modal-scroll {
                padding: 14px;
            }
        }
    `;

    document.head.appendChild(styles);

    reelModal = document.createElement("div");
    reelModal.id = "reelDetailModal";
    reelModal.hidden = true;

    reelModal.innerHTML = `
        <div class="reel-modal-overlay" id="reelModalOverlay"></div>

        <div class="reel-modal-container">

            <div class="reel-modal-video-section">
                <video
                    id="reelModalVideo"
                    class="reel-modal-video"
                    controls
                    playsinline
                ></video>
            </div>

            <div class="reel-modal-details">

                <div class="reel-modal-header">
                    <span class="reel-modal-heading">REEL DETAILS</span>

                    <button
                        type="button"
                        class="reel-modal-close"
                        id="closeReelModal"
                        aria-label="Close reel details"
                    >&times;</button>
                </div>

                <div class="reel-modal-scroll" id="reelModalBody"></div>

            </div>
        </div>
    `;

    document.body.appendChild(reelModal);

    reelModalBody = document.getElementById("reelModalBody");

    document.getElementById("closeReelModal")
        ?.addEventListener("click", closeReelModal);

    document.getElementById("reelModalOverlay")
        ?.addEventListener("click", closeReelModal);
}

// ==========================================
// OPEN REEL DETAILS
// ==========================================

async function openReelModal(reelId) {
    createReelModal();

    activeReelId = reelId;

    reelModal.hidden = false;
    document.body.style.overflow = "hidden";

    reelModalBody.innerHTML = `
        <p class="reel-modal-empty">Loading reel details...</p>
    `;

    try {
        const result = await apiRequest(`/reels/${encodeURIComponent(reelId)}`);

        const reel = result.reel;

        if (!reel) {
            throw new Error("Reel not found.");
        }

        const index = myReels.findIndex(
            item => String(item._id) === String(reelId)
        );

        if (index !== -1) {
            myReels[index] = reel;
        }

        renderReelModal(reel);
        renderMyReels();

        const video = document.getElementById("reelModalVideo");

        if (video) {
            video.play().catch(() => {});
        }

    } catch (error) {
        reelModalBody.innerHTML = `
            <p class="reel-modal-empty">
                ${escapeHTML(error.message)}
            </p>
        `;
    }
}

// ==========================================
// RENDER REEL DETAILS
// ==========================================

function renderReelModal(reel) {
    if (!reelModalBody) return;

    const creator = reel.user || {};

    // Reel likes are populated User documents from the API. Accept the
    // nested shape too so the names still render if a response wraps a user.
    const likes = Array.isArray(reel.likes)
        ? reel.likes.map(like => like?.user || like).filter(Boolean)
        : [];

    const comments = Array.isArray(reel.comments)
        ? reel.comments
        : [];

    const videoPath = reel.video
        ? getImageURL(reel.video)
        : "";

    const creatorName = escapeHTML(
        creator.name || "AURIVA User"
    );

    const creatorUsername = escapeHTML(
        creator.username || "username"
    );

    const caption = escapeHTML(
        reel.caption || "No caption added."
    );

    const date = escapeHTML(
        formatPostDate(reel.createdAt)
    );

    const likesHTML = likes.length
        ? likes.map(user => `
            <div class="reel-liked-user">
                ${getAvatarHTML(user, "reel-liked-avatar")}

                <div class="reel-liked-info">
                    <strong>${escapeHTML(user.name || user.displayName || "AURIVA User")}</strong>
                    <span>${escapeHTML(`@${String(user.username || "username").replace(/^@+/, "")}`)}</span>
                </div>
            </div>
        `).join("")
        : `<p class="reel-modal-empty">No likes yet.</p>`;

    const reelIsOwn = String(creator._id || "") ===
        String(currentUser?._id || currentUser?.id || "");

    reelModalBody.innerHTML = `
        <div class="reel-modal-creator">
            ${getAvatarHTML(creator, "reel-modal-avatar")}

            <div class="reel-modal-creator-info">
                <strong>${creatorName}</strong>
                <span>@${creatorUsername}</span>
            </div>
        </div>

        <div class="reel-modal-caption">
            ${caption}
        </div>

        <div class="reel-modal-date">
            Posted on ${date}
        </div>

        <div class="reel-modal-stats">

            <div class="reel-modal-stat">
                <strong>${Number(reel.views || 0)}</strong>
                <span>Views</span>
            </div>

            <div class="reel-modal-stat">
                <strong>${likes.length}</strong>
                <span>Likes</span>
            </div>

            <div class="reel-modal-stat">
                <strong>${comments.length}</strong>
                <span>Comments</span>
            </div>

        </div>

        <div class="reel-modal-section">

            <h3>Liked By (${likes.length})</h3>

            <div class="reel-liked-list">
                ${likesHTML}
            </div>

        </div>

        <div class="reel-modal-section">

            <h3>Comments (${comments.length})</h3>

            <div id="reelModalComments">
                ${renderComments(comments)}
            </div>

            <form
                id="reelCommentForm"
                class="reel-modal-comment-form"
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
    `;

    const video = document.getElementById("reelModalVideo");

    if (video && videoPath) {
        video.src = videoPath;
        video.load();
    }
}

// ==========================================
// CLOSE REEL DETAILS
// ==========================================

function closeReelModal() {
    if (!reelModal) return;

    const video = document.getElementById("reelModalVideo");

    if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
    }

    reelModal.hidden = true;

    if (reelModalBody) {
        reelModalBody.innerHTML = "";
    }

    activeReelId = null;

    const anotherModalOpen =
        (postModal && !postModal.hidden) ||
        (followModal && !followModal.hidden);

    if (!anotherModalOpen) {
        document.body.style.overflow = "";
    }
}

// ==========================================
// REEL MODAL COMMENT / REPLY EVENTS
// ==========================================

function setupReelModalEvents() {
    if (!reelModalBody) return;

    // REPLY BUTTON
    reelModalBody.addEventListener("click", (event) => {
        const replyButton = event.target.closest(".post-reply-toggle");

        if (!replyButton) return;

        const commentId = replyButton.dataset.commentId;

        const form = reelModalBody.querySelector(
            `.post-reply-form[data-comment-id="${commentId}"]`
        );

        if (!form) return;

        form.hidden = !form.hidden;

        if (!form.hidden) {
            form.querySelector("input")?.focus();
        }
    });

    // COMMENT AND REPLY SUBMISSION
    reelModalBody.addEventListener("submit", async (event) => {
        const form = event.target;

        // ADD COMMENT
        if (form.id === "reelCommentForm") {
            event.preventDefault();

            const input = form.querySelector('[name="commentText"]');
            const text = input.value.trim();

            if (!text || !activeReelId) return;

            const reelId = activeReelId;

            const button = form.querySelector("button");

            button.disabled = true;
            button.textContent = "Posting...";

            try {
                await apiRequest(`/reels/${reelId}/comments`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ text })
                });

                const result = await apiRequest(
                    `/reels/${encodeURIComponent(reelId)}`
                );

                const reel = result.reel;

                const index = myReels.findIndex(
                    item => String(item._id) === String(reelId)
                );

                if (index !== -1) {
                    myReels[index] = reel;
                }

                renderReelModal(reel);
                renderMyReels();

            } catch (error) {
                showMessage(error.message);

                button.disabled = false;
                button.textContent = "Comment";
            }

            return;
        }

        // ADD REPLY
        if (form.classList.contains("post-reply-form")) {
            event.preventDefault();

            const reelId = activeReelId;
            const commentId = form.dataset.commentId;

            const input = form.querySelector('[name="replyText"]');
            const text = input.value.trim();

            if (!text || !reelId) return;

            const button = form.querySelector("button");

            button.disabled = true;
            button.textContent = "Sending...";

            try {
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

                const result = await apiRequest(
                    `/reels/${encodeURIComponent(reelId)}`
                );

                const reel = result.reel;

                const index = myReels.findIndex(
                    item => String(item._id) === String(reelId)
                );

                if (index !== -1) {
                    myReels[index] = reel;
                }

                renderReelModal(reel);
                renderMyReels();

            } catch (error) {
                showMessage(error.message);

                button.disabled = false;
                button.textContent = "Reply";
            }
        }
    });
}

// ==========================================
// INITIALIZE REEL MODAL
// ==========================================

createReelModal();
setupReelModalEvents();

document.addEventListener("keydown", (event) => {
    if (
        event.key === "Escape" &&
        reelModal &&
        !reelModal.hidden
    ) {
        closeReelModal();
    }
});

// ==========================================
// LOAD SAVED POSTS
// ==========================================


// ==========================================
// LOAD SAVED POSTS + REELS
// ==========================================

async function loadSavedPosts() {
    if (!savedGrid) return;

    if (savedLoading) savedLoading.hidden = false;
    if (savedError) savedError.hidden = true;
    if (emptySaved) emptySaved.hidden = true;

    savedGrid.innerHTML = "";

    try {
        const [postsResult, reelsResult] = await Promise.all([
            apiRequest("/bookmarks"),
            apiRequest("/bookmarks/reels")
        ]);

        // SAVED POSTS
        savedPosts = (postsResult.bookmarks || [])
            .filter(bookmark => bookmark.post)
            .map(bookmark => ({
                ...bookmark.post,
                bookmarkId: bookmark._id
            }));

        // SAVED REELS
        const reelBookmarks =
            reelsResult.bookmarks ||
            reelsResult.reels ||
            [];

        savedReels = reelBookmarks
            .map(bookmark => {
                const reel = bookmark.reel || bookmark;

                if (!reel || !reel._id) return null;

                return {
                    ...reel,
                    bookmarkId: bookmark._id || null
                };
            })
            .filter(Boolean);

        savedLoaded = true;

        renderSavedPosts();

    } catch (error) {
        console.error("Load Saved Items Error:", error);

        if (savedError) {
            savedError.textContent = error.message;
            savedError.hidden = false;
        }

    } finally {
        if (savedLoading) savedLoading.hidden = true;
    }
}


// ==========================================
// RENDER SAVED POSTS + REELS
// ==========================================

function renderSavedPosts() {
    if (!savedGrid) return;

    savedGrid.innerHTML = "";

    const totalSaved = savedPosts.length + savedReels.length;

    if (savedPostsCount) {
        savedPostsCount.textContent = totalSaved;
    }

    if (totalSaved === 0) {
        if (emptySaved) {
            emptySaved.hidden = false;
        }
        return;
    }

    if (emptySaved) {
        emptySaved.hidden = true;
    }

    // ======================================
    // RENDER SAVED POSTS
    // ======================================

    savedPosts.forEach(post => {
        const card = document.createElement("div");

        card.className = "post-card saved-post-card";
        card.setAttribute("role", "button");
        card.setAttribute("tabindex", "0");

        const image = post.image
            ? getImageURL(post.image)
            : "";

        const likes = Array.isArray(post.likes)
            ? post.likes.length
            : 0;

        const comments = Array.isArray(post.comments)
            ? post.comments.length
            : 0;

        card.innerHTML = `
            <span class="saved-item-type">POST</span>

            ${
                image
                    ? `
                        <img
                            src="${escapeHTML(image)}"
                            alt="Saved post"
                            class="post-card-image"
                            loading="lazy"
                        >
                    `
                    : `
                        <div class="post-text-preview">
                            <p>
                                ${escapeHTML(post.caption || "No caption")}
                            </p>
                        </div>
                    `
            }

            <div class="post-card-overlay">
                <span class="post-overlay-stat">♥ ${likes}</span>
                <span class="post-overlay-stat">☁ ${comments}</span>
            </div>

            <button
                type="button"
                class="saved-remove-btn"
                title="Remove from saved"
                aria-label="Remove saved post"
            >×</button>
        `;

        card.querySelector(".saved-remove-btn")
            ?.addEventListener("click", event => {
                event.stopPropagation();
                removeSavedPost(post._id);
            });

        card.addEventListener("click", () => {
            openPostModal(post._id, savedPosts);
        });

        card.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openPostModal(post._id, savedPosts);
            }
        });

        savedGrid.appendChild(card);
    });


    // ======================================
    // RENDER SAVED REELS
    // ======================================

    savedReels.forEach(reel => {
        const card = document.createElement("div");

        card.className = "reel-card saved-reel-card";
        card.setAttribute("role", "button");
        card.setAttribute("tabindex", "0");
        card.setAttribute("aria-label", "Open saved reel");

        const videoURL = reel.video
            ? getImageURL(reel.video)
            : "";

        const likes = Array.isArray(reel.likes)
            ? reel.likes.length
            : 0;

        const comments = Array.isArray(reel.comments)
            ? reel.comments.length
            : 0;

        card.innerHTML = `
            <span class="saved-item-type">REEL</span>

            <video
                class="reel-card-video"
                src="${escapeHTML(videoURL)}"
                muted
                playsinline
                preload="metadata"
            ></video>

            <div class="reel-card-overlay">
                <span>▶ ${Number(reel.views || 0)}</span>
                <span>♥ ${likes}</span>
                <span>☁ ${comments}</span>
            </div>

            <div class="reel-card-caption">
                ${escapeHTML(reel.caption || "")}
            </div>

            <button
                type="button"
                class="saved-remove-btn"
                title="Remove from saved"
                aria-label="Remove saved reel"
            >×</button>
        `;

        const video = card.querySelector("video");

        card.addEventListener("mouseenter", () => {
            video?.play().catch(() => {});
        });

        card.addEventListener("mouseleave", () => {
            if (video) {
                video.pause();
                video.currentTime = 0;
            }
        });

        card.querySelector(".saved-remove-btn")
            ?.addEventListener("click", event => {
                event.stopPropagation();
                removeSavedReel(reel._id);
            });

        card.addEventListener("click", () => {
            openReelModal(reel._id);
        });

        card.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openReelModal(reel._id);
            }
        });

        savedGrid.appendChild(card);
    });
}


// ==========================================
// REMOVE SAVED POST
// ==========================================

async function removeSavedPost(postId) {
    const confirmed = window.confirm(
        "Remove this post from your saved collection?"
    );

    if (!confirmed) return;

    try {
        await apiRequest(`/bookmarks/${encodeURIComponent(postId)}`, {
            method: "DELETE"
        });

        savedPosts = savedPosts.filter(
            post => String(post._id) !== String(postId)
        );

        renderSavedPosts();

        showMessage("Post removed from Saved!", "success");

    } catch (error) {
        showMessage(error.message);
    }
}


// ==========================================
// REMOVE SAVED REEL
// ==========================================

async function removeSavedReel(reelId) {
    const confirmed = window.confirm(
        "Remove this Reel from your saved collection?"
    );

    if (!confirmed) return;

    try {
        await apiRequest(
            `/bookmarks/reels/${encodeURIComponent(reelId)}`,
            {
                method: "DELETE"
            }
        );

        savedReels = savedReels.filter(
            reel => String(reel._id) !== String(reelId)
        );

        renderSavedPosts();

        showMessage("Reel removed from Saved!", "success");

    } catch (error) {
        showMessage(error.message);
    }
}

// ==========================================
// FORMAT POST DATE
// ==========================================

function formatPostDate(dateValue) {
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

// ==========================================
// RENDER REPLIES
// ==========================================

function renderReplies(replies = []) {
    if (!Array.isArray(replies) || replies.length === 0) {
        return "";
    }

    return replies.map((reply) => {
        const user = reply.user || {};

        const username = escapeHTML(
            user.username || user.name || "User"
        );

        const text = escapeHTML(reply.text || "");

        return `
            <div class="post-reply-item">
                ${getAvatarHTML(user, "post-reply-avatar")}

                <div class="post-reply-content">
                    <strong>@${username}</strong>
                    <p>${text}</p>
                    <small>${escapeHTML(formatPostDate(reply.createdAt))}</small>
                </div>
            </div>
        `;
    }).join("");
}

// ==========================================
// RENDER COMMENTS + REPLY FORMS
// ==========================================

function renderComments(comments = []) {
    if (!Array.isArray(comments) || comments.length === 0) {
        return `
            <p class="post-detail-date">
                No comments yet. Be the first to comment!
            </p>
        `;
    }

    return comments.map((comment) => {
        const user = comment.user || {};

        const username = escapeHTML(
            user.username || user.name || "User"
        );

        const text = escapeHTML(comment.text || "");
        const commentId = escapeHTML(comment._id || "");

        return `
            <div class="post-detail-comment" data-comment-id="${commentId}">

                <div class="post-comment-main">
                    ${getAvatarHTML(user)}

                    <div class="post-comment-content">
                        <strong>@${username}</strong>
                        <p>${text}</p>

                        <div class="post-comment-actions">
                            <small>${escapeHTML(formatPostDate(comment.createdAt))}</small>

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
                    ${renderReplies(comment.replies || [])}
                </div>

            </div>
        `;
    }).join("");
}

// ==========================================
// OPEN POST DETAILS MODAL
// ==========================================

async function openPostModal(postId, sourcePosts = myPosts) {
    const post = sourcePosts.find(
        (item) => String(item._id) === String(postId)
    );

    if (!post) return;

    activePostId = postId;

    const likes = Array.isArray(post.likes)
        ? post.likes.length
        : 0;

    const comments = Array.isArray(post.comments)
        ? post.comments.length
        : 0;

    const image = post.image ? getImageURL(post.image) : "";

    const caption = escapeHTML(
        post.caption || "No caption added."
    );

    const date = escapeHTML(
        formatPostDate(post.createdAt)
    );

    const imageHTML = image
        ? `
            <img
                src="${escapeHTML(image)}"
                alt="Post image"
                class="post-detail-image"
            >
        `
        : "";

    const isOwnPost = myPosts.some(
        (item) => String(item._id) === String(postId)
    );

    postModalBody.innerHTML = `
        <div class="post-detail-content">

            ${imageHTML}

            <div class="post-detail-caption">
                ${caption}
            </div>

            <div class="post-detail-meta">
                <span>♥ ${likes} Likes</span>
                <span>☁ ${comments} Comments</span>
            </div>

            <p class="post-detail-date">
                Posted on ${date}
            </p>

            <div class="post-detail-likes">
                <h3>Liked By</h3>

                <div id="postLikesList">
                    <p class="post-detail-date">Loading likes...</p>
                </div>
            </div>

            <div class="post-detail-comments">
                <h3>Comments (${comments})</h3>

                <div id="postCommentsList">
                    ${renderComments(post.comments || [])}
                </div>

                <form id="postCommentForm" class="post-comment-form">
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

            ${
                isOwnPost
                    ? `
                        <button
                            type="button"
                            class="delete-post-btn"
                            id="deletePostBtn"
                        >
                            Delete This Post
                        </button>
                    `
                    : ""
            }

        </div>
    `;

    postModal.hidden = false;
    document.body.style.overflow = "hidden";

    document.getElementById("deletePostBtn")
        ?.addEventListener("click", () => {
            deleteMyPost(post._id);
        });

    await loadPostLikes(post._id);
}

// ==========================================
// LOAD USERS WHO LIKED A POST
// ==========================================

async function loadPostLikes(postId) {
    const likesList = document.getElementById("postLikesList");

    if (!likesList) return;

    try {
        const result = await apiRequest(`/posts/${postId}/likes`);

        const users = result.users || [];

        if (users.length === 0) {
            likesList.innerHTML = `
                <p class="post-detail-date">No likes yet.</p>
            `;
            return;
        }

        likesList.innerHTML = users.map((user) => {
            const name = escapeHTML(user.name || "AURIVA User");
            const username = escapeHTML(user.username || "username");

            return `
                <div class="post-liked-user">

                    ${getAvatarHTML(user, "post-liked-avatar")}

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
// TOGGLE REPLY FORM
// ==========================================

if (postModalBody) {
    postModalBody.addEventListener("click", (event) => {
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
// ADD COMMENT OR REPLY
// ==========================================

if (postModalBody) {
    postModalBody.addEventListener("submit", async (event) => {
        const form = event.target;

        // ADD COMMENT
        if (form.id === "postCommentForm") {
            event.preventDefault();

            const input = form.querySelector('[name="commentText"]');
            const text = input.value.trim();

            if (!text || !activePostId) return;

            const button = form.querySelector("button");
            button.disabled = true;
            button.textContent = "Posting...";

            try {
                const postId = activePostId;

                await apiRequest(`/posts/${postId}/comments`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ text })
                });

                await loadMyPosts();

                openPostModal(postId, myPosts);

            } catch (error) {
                showMessage(error.message);

                button.disabled = false;
                button.textContent = "Comment";
            }

            return;
        }

        // ADD REPLY
        if (form.classList.contains("post-reply-form")) {
            event.preventDefault();

            const commentId = form.dataset.commentId;
            const input = form.querySelector('[name="replyText"]');
            const text = input.value.trim();

            if (!text || !activePostId) return;

            const button = form.querySelector("button");
            button.disabled = true;
            button.textContent = "Sending...";

            try {
                const postId = activePostId;

                await apiRequest(
                    `/posts/${postId}/comments/${commentId}/replies`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({ text })
                    }
                );

                await loadMyPosts();

                openPostModal(postId, myPosts);

            } catch (error) {
                showMessage(error.message);

                button.disabled = false;
                button.textContent = "Reply";
            }
        }
    });
}

// ==========================================
// CLOSE POST MODAL
// ==========================================

function closePostModal() {
    if (!postModal) return;

    postModal.hidden = true;
    postModalBody.innerHTML = "";

    activePostId = null;

    if (
        !(reelModal && !reelModal.hidden) &&
        !(followModal && !followModal.hidden)
    ) {
        document.body.style.overflow = "";
    }
}

if (closePostModalBtn) {
    closePostModalBtn.addEventListener(
        "click",
        closePostModal
    );
}

if (postModalOverlay) {
    postModalOverlay.addEventListener(
        "click",
        closePostModal
    );
}

document.addEventListener("keydown", (event) => {
    if (
        event.key === "Escape" &&
        postModal &&
        !postModal.hidden
    ) {
        closePostModal();
    }
});

// ==========================================
// DELETE MY POST
// ==========================================

async function deleteMyPost(postId) {
    const confirmed = window.confirm(
        "Are you sure you want to delete this post? This action cannot be undone."
    );

    if (!confirmed) return;

    const deleteButton = document.getElementById("deletePostBtn");

    if (deleteButton) {
        deleteButton.disabled = true;
        deleteButton.textContent = "Deleting...";
    }

    try {
        await apiRequest(`/posts/${postId}`, {
            method: "DELETE"
        });

        myPosts = myPosts.filter(
            (post) => String(post._id) !== String(postId)
        );

        savedPosts = savedPosts.filter(
            (post) => String(post._id) !== String(postId)
        );

        renderMyPosts();
        renderSavedPosts();
        closePostModal();

        showMessage("Post deleted successfully!", "success");

    } catch (error) {
        if (deleteButton) {
            deleteButton.disabled = false;
            deleteButton.textContent = "Delete This Post";
        }

        showMessage(error.message);
    }
}

// ==========================================
// LOGOUT
// ==========================================

document.getElementById("logoutBtn")?.addEventListener("click", () => {
    localStorage.removeItem("aurivaToken");
    localStorage.removeItem("aurivaUser");

    window.location.replace("index.html");
});

// ==========================================
// FOLLOWERS & FOLLOWING MODAL
// ==========================================

const followersBtn = document.getElementById("followersBtn");
const followingBtn = document.getElementById("followingBtn");

const followModal = document.getElementById("followModal");
const followModalOverlay = document.getElementById("followModalOverlay");
const followModalTitle = document.getElementById("followModalTitle");
const closeFollowModalBtn = document.getElementById("closeFollowModal");

const followListLoading = document.getElementById("followListLoading");
const followListError = document.getElementById("followListError");
const emptyFollowList = document.getElementById("emptyFollowList");
const emptyFollowTitle = document.getElementById("emptyFollowTitle");
const emptyFollowText = document.getElementById("emptyFollowText");
const followList = document.getElementById("followList");

let currentFollowType = "followers";

// ==========================================
// OPEN FOLLOW MODAL
// ==========================================

async function openFollowModal(type) {
    if (!currentUser) return;

    const userId = currentUser._id || currentUser.id;

    if (!userId) {
        showMessage("Unable to identify your account.");
        return;
    }

    currentFollowType = type;

    const isFollowers = type === "followers";

    followModalTitle.textContent = isFollowers
        ? "Followers"
        : "Following";

    followList.innerHTML = "";
    followListError.hidden = true;
    emptyFollowList.hidden = true;
    followListLoading.hidden = false;

    followModal.hidden = false;
    document.body.style.overflow = "hidden";

    try {
        const [listResult, followingResult] = await Promise.all([
            apiRequest(`/users/${userId}/${type}`),
            apiRequest(`/users/${userId}/following`)
        ]);

        const users = isFollowers
            ? listResult.followers || []
            : listResult.following || [];

        const followingIds = new Set(
            (followingResult.following || []).map(
                user => String(user._id)
            )
        );

        followListLoading.hidden = true;

        if (users.length === 0) {
            emptyFollowTitle.textContent = isFollowers
                ? "No Followers Yet"
                : "Not Following Anyone";

            emptyFollowText.textContent = isFollowers
                ? "When people follow you, they will appear here."
                : "Users you follow will appear here.";

            emptyFollowList.hidden = false;
            return;
        }

        renderFollowList(users, followingIds);

    } catch (error) {
        followListLoading.hidden = true;
        followListError.textContent = error.message;
        followListError.hidden = false;
    }
}

// ==========================================
// RENDER FOLLOW LIST
// ==========================================

function renderFollowList(users, followingIds) {
    followList.innerHTML = "";

    users.forEach((user) => {
        const userId = String(user._id);

        const userItem = document.createElement("div");
        userItem.className = "follow-user";
        userItem.dataset.userId = userId;

        const avatar = document.createElement("div");
        avatar.className = "follow-user-avatar";

        const userName = user.name || "AURIVA User";
        const username = user.username || "username";

        if (user.profilePicture) {
            const image = document.createElement("img");

            image.src = getImageURL(user.profilePicture);
            image.alt = userName;

            image.onerror = () => {
                avatar.innerHTML = "";
                avatar.textContent = userName.charAt(0).toUpperCase();
            };

            avatar.appendChild(image);
        } else {
            avatar.textContent = userName.charAt(0).toUpperCase();
        }

        const info = document.createElement("div");
        info.className = "follow-user-info";

        const nameElement = document.createElement("h3");
        nameElement.textContent = userName;

        const usernameElement = document.createElement("p");
        usernameElement.textContent = `@${username}`;

        info.appendChild(nameElement);
        info.appendChild(usernameElement);

        const followButton = document.createElement("button");
        followButton.type = "button";
        followButton.className = "follow-action-btn";

        const isFollowing = followingIds.has(userId);

        updateFollowButton(followButton, isFollowing);

        followButton.addEventListener("click", () => {
            handleFollowToggle(userId, followButton, userItem);
        });

        userItem.appendChild(avatar);
        userItem.appendChild(info);
        userItem.appendChild(followButton);

        followList.appendChild(userItem);
    });
}

// ==========================================
// UPDATE FOLLOW BUTTON
// ==========================================

function updateFollowButton(button, isFollowing) {
    button.textContent = isFollowing ? "Following" : "Follow";

    button.classList.toggle("is-following", isFollowing);
    button.classList.toggle("is-follow", !isFollowing);
}

// ==========================================
// FOLLOW / UNFOLLOW
// ==========================================

async function handleFollowToggle(userId, button, userItem) {
    if (button.disabled) return;

    button.disabled = true;

    const previousText = button.textContent;
    button.textContent = "Please wait...";

    try {
        const result = await apiRequest(
            `/users/${userId}/follow`,
            {
                method: "PUT"
            }
        );

        currentUser.following = result.followingCount;

        displayProfile(currentUser);

        updateFollowButton(button, result.isFollowing);

        if (!result.isFollowing && currentFollowType === "following") {
            userItem.remove();

            if (!followList.querySelector(".follow-user")) {
                emptyFollowTitle.textContent = "Not Following Anyone";
                emptyFollowText.textContent =
                    "Users you follow will appear here.";

                emptyFollowList.hidden = false;
            }
        }

        showMessage(result.message, "success");

    } catch (error) {
        button.textContent = previousText;
        showMessage(error.message);

    } finally {
        button.disabled = false;
    }
}

// ==========================================
// CLOSE FOLLOW MODAL
// ==========================================

function closeFollowModal() {
    if (!followModal) return;

    followModal.hidden = true;
    followList.innerHTML = "";

    if (
        !(reelModal && !reelModal.hidden) &&
        !(postModal && !postModal.hidden)
    ) {
        document.body.style.overflow = "";
    }
}

// ==========================================
// FOLLOW MODAL EVENTS
// ==========================================

if (followersBtn) {
    followersBtn.addEventListener("click", () => {
        openFollowModal("followers");
    });
}

if (followingBtn) {
    followingBtn.addEventListener("click", () => {
        openFollowModal("following");
    });
}

if (closeFollowModalBtn) {
    closeFollowModalBtn.addEventListener(
        "click",
        closeFollowModal
    );
}

if (followModalOverlay) {
    followModalOverlay.addEventListener(
        "click",
        closeFollowModal
    );
}

document.addEventListener("keydown", (event) => {
    if (
        event.key === "Escape" &&
        followModal &&
        !followModal.hidden
    ) {
        closeFollowModal();
    }
});

// ==========================================
// INITIALIZE PROFILE PAGE
// ==========================================

loadProfile();
