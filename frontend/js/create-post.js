
/* ==========================================
   AURIVA — CREATE POST
   Image Upload + Caption + MongoDB
========================================== */

const API_BASE_URL = "http://localhost:5000/api";
const SERVER_URL = "http://localhost:5000";

const token = localStorage.getItem("aurivaToken");

let savedUser = {};

try {
    savedUser = JSON.parse(
        localStorage.getItem("aurivaUser") || "{}"
    );
} catch (error) {
    savedUser = {};
}


// ==========================================
// AUTHENTICATION CHECK
// ==========================================

if (!token) {
    window.location.href = "index.html";
}


// ==========================================
// DOM ELEMENTS
// ==========================================

const createPostForm = document.getElementById("createPostForm");

const captionInput = document.getElementById("caption");
const charCount = document.getElementById("charCount");

const imageInput = document.getElementById("imageInput");
const uploadArea = document.getElementById("uploadArea");

const uploadPlaceholder = document.getElementById("uploadPlaceholder");
const imagePreview = document.getElementById("imagePreview");

const previewImage = document.getElementById("previewImage");
const imageFileName = document.getElementById("imageFileName");

const browseBtn = document.getElementById("browseBtn");
const changeImageBtn = document.getElementById("changeImageBtn");
const removeImageBtn = document.getElementById("removeImageBtn");

const publishBtn = document.getElementById("publishBtn");
const publishText = document.getElementById("publishText");

const formMessage = document.getElementById("formMessage");

const userName = document.getElementById("userName");
const userHandle = document.getElementById("userHandle");

const userAvatar = document.getElementById("userAvatar");
const topAvatar = document.getElementById("topAvatar");
const topUsername = document.getElementById("topUsername");


// ==========================================
// CURRENT IMAGE
// ==========================================

let selectedImage = null;
let previewObjectURL = null;


// ==========================================
// SHOW MESSAGE
// ==========================================

function showMessage(message, type = "error") {

    if (!formMessage) return;

    formMessage.textContent = message;
    formMessage.className = `form-message ${type}`;

}

function clearMessage() {

    if (!formMessage) return;

    formMessage.textContent = "";
    formMessage.className = "form-message";

}


// ==========================================
// USER INFORMATION
// ==========================================

function loadUserInformation() {

    const name = savedUser.name || "AURIVA User";

    const username = savedUser.username
        ? `@${savedUser.username}`
        : "@aurivauser";

    if (userName) {
        userName.textContent = name;
    }

    if (userHandle) {
        userHandle.textContent = username;
    }

    if (topUsername) {
        topUsername.textContent = savedUser.username || "My Profile";
    }

    const profilePicture = savedUser.profilePicture;

    if (profilePicture) {

        const pictureURL = profilePicture.startsWith("http")
            ? profilePicture
            : `${SERVER_URL}${profilePicture}`;

        if (userAvatar) {
            userAvatar.innerHTML = `
                <img src="${pictureURL}" alt="Profile Picture">
            `;
        }

        if (topAvatar) {
            topAvatar.innerHTML = `
                <img src="${pictureURL}" alt="Profile Picture">
            `;
        }

    } else {

        const firstLetter = name.charAt(0).toUpperCase();

        if (userAvatar) {
            userAvatar.textContent = firstLetter;
        }

        if (topAvatar) {
            topAvatar.textContent = firstLetter;
        }

    }
}

loadUserInformation();


// ==========================================
// CAPTION CHARACTER COUNTER
// ==========================================

if (captionInput && charCount) {

    captionInput.addEventListener("input", function () {

        charCount.textContent = captionInput.value.length;

    });

}


// ==========================================
// OPEN FILE SELECTOR
// ==========================================

if (browseBtn && imageInput) {

    browseBtn.addEventListener("click", function (event) {

        event.preventDefault();
        imageInput.click();

    });

}

if (changeImageBtn && imageInput) {

    changeImageBtn.addEventListener("click", function (event) {

        event.preventDefault();
        imageInput.click();

    });

}


// ==========================================
// VALIDATE IMAGE
// ==========================================

function validateImage(file) {

    if (!file) {
        return false;
    }

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {

        showMessage(
            "Only JPG, PNG and WEBP images are allowed.",
            "error"
        );

        return false;
    }

    const maxSize = 5 * 1024 * 1024;

    if (file.size > maxSize) {

        showMessage(
            "Image size cannot exceed 5 MB.",
            "error"
        );

        return false;
    }

    return true;
}


// ==========================================
// SELECT IMAGE
// ==========================================

function selectImage(file) {

    clearMessage();

    if (!validateImage(file)) {
        if (imageInput) imageInput.value = "";
        return;
    }

    selectedImage = file;

    if (previewObjectURL) {
        URL.revokeObjectURL(previewObjectURL);
    }

    previewObjectURL = URL.createObjectURL(file);

    if (previewImage) {
        previewImage.src = previewObjectURL;
    }

    if (imageFileName) {
        imageFileName.textContent = file.name;
    }

    if (uploadPlaceholder) {
        uploadPlaceholder.hidden = true;
    }

    if (imagePreview) {
        imagePreview.hidden = false;
    }

}


// ==========================================
// IMAGE INPUT CHANGE
// ==========================================

if (imageInput) {

    imageInput.addEventListener("change", function () {

        const file = imageInput.files[0];

        if (file) {
            selectImage(file);
        }

    });

}


// ==========================================
// REMOVE IMAGE
// ==========================================

if (removeImageBtn) {

    removeImageBtn.addEventListener("click", function () {

        selectedImage = null;

        if (imageInput) {
            imageInput.value = "";
        }

        if (previewImage) {
            previewImage.removeAttribute("src");
        }

        if (previewObjectURL) {
            URL.revokeObjectURL(previewObjectURL);
            previewObjectURL = null;
        }

        if (imagePreview) {
            imagePreview.hidden = true;
        }

        if (uploadPlaceholder) {
            uploadPlaceholder.hidden = false;
        }

        clearMessage();

    });

}


// ==========================================
// DRAG AND DROP
// ==========================================

if (uploadArea) {

    uploadArea.addEventListener("dragover", function (event) {

        event.preventDefault();

        uploadArea.classList.add("drag-over");

    });

    uploadArea.addEventListener("dragleave", function (event) {

        event.preventDefault();

        uploadArea.classList.remove("drag-over");

    });

    uploadArea.addEventListener("drop", function (event) {

        event.preventDefault();

        uploadArea.classList.remove("drag-over");

        const file = event.dataTransfer.files[0];

        if (file) {
            selectImage(file);
        }

    });

}


// ==========================================
// RESET FORM
// ==========================================

function resetCreatePostForm() {

    if (createPostForm) {
        createPostForm.reset();
    }

    selectedImage = null;

    if (imageInput) {
        imageInput.value = "";
    }

    if (charCount) {
        charCount.textContent = "0";
    }

    if (previewImage) {
        previewImage.removeAttribute("src");
    }

    if (previewObjectURL) {
        URL.revokeObjectURL(previewObjectURL);
        previewObjectURL = null;
    }

    if (imagePreview) {
        imagePreview.hidden = true;
    }

    if (uploadPlaceholder) {
        uploadPlaceholder.hidden = false;
    }

}


// ==========================================
// SUBMIT BUTTON LOADING
// ==========================================

function setPublishingState(isPublishing) {

    if (!publishBtn) return;

    publishBtn.disabled = isPublishing;

    if (publishText) {

        publishText.textContent = isPublishing
            ? "Publishing..."
            : "Publish Post";

    }

}


// ==========================================
// CREATE POST API
// POST /api/posts
// ==========================================

if (createPostForm) {

    createPostForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        clearMessage();

        const caption = captionInput
            ? captionInput.value.trim()
            : "";

        // Empty post validation

        if (!caption && !selectedImage) {

            showMessage(
                "Please write a caption or select an image.",
                "error"
            );

            return;
        }

        // Caption validation

        if (caption.length > 2200) {

            showMessage(
                "Caption cannot exceed 2200 characters.",
                "error"
            );

            return;
        }

        // Image validation

        if (selectedImage && !validateImage(selectedImage)) {
            return;
        }

        // Prepare FormData

        const formData = new FormData();

        formData.append("caption", caption);

        if (selectedImage) {
            formData.append("image", selectedImage);
        }

        setPublishingState(true);

        showMessage(
            "Your post is being published...",
            "info"
        );

        try {

            const response = await fetch(
                `${API_BASE_URL}/posts`,
                {
                    method: "POST",

                    headers: {
                        Authorization: `Bearer ${token}`
                    },

                    body: formData
                }
            );

            const result = await response.json();

            // Authentication error

            if (response.status === 401 || response.status === 403) {

                localStorage.removeItem("aurivaToken");
                localStorage.removeItem("aurivaUser");

                showMessage(
                    "Your session has expired. Please log in again.",
                    "error"
                );

                setTimeout(() => {
                    window.location.href = "index.html";
                }, 1500);

                return;
            }

            // API error

            if (!response.ok || !result.success) {

                throw new Error(
                    result.message || "Failed to publish your post."
                );

            }

            // Success

            showMessage(
                "Your post has been published successfully!",
                "success"
            );

            console.log("Created Post:", result.post);

            resetCreatePostForm();

        } catch (error) {

            console.error("Create Post Error:", error);

            showMessage(
                error.message || "Something went wrong. Please try again.",
                "error"
            );

        } finally {

            setPublishingState(false);

        }

    });

}


// ==========================================
// CLEANUP
// ==========================================

window.addEventListener("beforeunload", function () {

    if (previewObjectURL) {
        URL.revokeObjectURL(previewObjectURL);
    }

});

console.log("AURIVA Create Post JavaScript Loaded Successfully!");
