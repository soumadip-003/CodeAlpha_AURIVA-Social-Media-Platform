
const express = require("express");
const protect = require("../middleware/authMiddleware");
const User = require("../models/User");
const Post = require("../models/Post");
const Notification = require("../models/Notification");
const upload = require("../middleware/uploadMiddleware");

const router = express.Router();

const isValidId = id => /^[0-9a-fA-F]{24}$/.test(id);


// ==========================================
// GET /api/users/profile
// Fetch Logged-in User Profile
// ==========================================

router.get("/profile", protect, async (req, res) => {
    try {
        res.status(200).json({
            success: true,
            message: "Profile fetched successfully!",
            user: {
                id: req.user._id,
                name: req.user.name,
                username: req.user.username,
                email: req.user.email,
                profilePicture: req.user.profilePicture,
                bio: req.user.bio,
                followers: req.user.followers.length,
                following: req.user.following.length
            }
        });
    } catch (error) {
        console.error("Profile Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to fetch profile."
        });
    }
});


// ==========================================
// PUT /api/users/profile
// Update User Profile
// ==========================================

router.put("/profile", protect, async (req, res) => {
    try {
        const { name, username, bio } = req.body;
        const updates = {};

        if (name !== undefined) {
            if (typeof name !== "string" || !name.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Name cannot be empty."
                });
            }

            if (name.trim().length > 50) {
                return res.status(400).json({
                    success: false,
                    message: "Name cannot exceed 50 characters."
                });
            }

            updates.name = name.trim();
        }

        if (username !== undefined) {
            if (typeof username !== "string") {
                return res.status(400).json({
                    success: false,
                    message: "Invalid username."
                });
            }

            const cleanUsername = username.trim().toLowerCase();
            const usernameRegex = /^[a-z0-9_]+$/;

            if (
                cleanUsername.length < 3 ||
                cleanUsername.length > 20 ||
                !usernameRegex.test(cleanUsername)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Username must be 3-20 characters and contain only letters, numbers and underscores."
                });
            }

            const existingUser = await User.findOne({
                username: cleanUsername,
                _id: { $ne: req.user._id }
            });

            if (existingUser) {
                return res.status(409).json({
                    success: false,
                    message: "Username already exists."
                });
            }

            updates.username = cleanUsername;
        }

        if (bio !== undefined) {
            if (typeof bio !== "string" || bio.length > 160) {
                return res.status(400).json({
                    success: false,
                    message: "Bio must be a string and cannot exceed 160 characters."
                });
            }

            updates.bio = bio.trim();
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please provide at least one field to update."
            });
        }

        const updatedUser = await User.findByIdAndUpdate(
            req.user._id,
            { $set: updates },
            {
                new: true,
                runValidators: true
            }
        );

        res.status(200).json({
            success: true,
            message: "Profile updated successfully!",
            user: {
                id: updatedUser._id,
                name: updatedUser.name,
                username: updatedUser.username,
                email: updatedUser.email,
                profilePicture: updatedUser.profilePicture,
                bio: updatedUser.bio
            }
        });
    } catch (error) {
        console.error("Profile Update Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to update profile."
        });
    }
});


// ==========================================
// POST /api/users/profile-picture
// Upload Profile Picture
// ==========================================

router.post(
    "/profile-picture",
    protect,
    (req, res, next) => {
        upload.single("profilePicture")(req, res, error => {
            if (error) {
                return res.status(400).json({
                    success: false,
                    message: error.message
                });
            }

            next();
        });
    },
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Please select an image to upload."
                });
            }

            const profilePicture = `/uploads/${req.file.filename}`;

            const updatedUser = await User.findByIdAndUpdate(
                req.user._id,
                { profilePicture },
                {
                    new: true,
                    runValidators: true
                }
            );

            res.status(200).json({
                success: true,
                message: "Profile picture uploaded successfully!",
                profilePicture: updatedUser.profilePicture
            });
        } catch (error) {
            console.error("Profile Picture Error:", error.message);

            res.status(500).json({
                success: false,
                message: "Failed to upload profile picture."
            });
        }
    }
);


// ==========================================
// SAVED POSTS
// ==========================================

// GET /api/users/saved-posts

router.get("/saved-posts", protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id)
            .populate({
                path: "savedPosts",
                select: "user caption image createdAt",
                populate: {
                    path: "user",
                    select: "name username profilePicture"
                }
            });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const posts = (user.savedPosts || []).filter(Boolean);

        res.status(200).json({
            success: true,
            totalPosts: posts.length,
            posts
        });
    } catch (error) {
        console.error("Fetch Saved Posts Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch saved posts."
        });
    }
});


// PUT /api/users/saved-posts/:postId

router.put("/saved-posts/:postId", protect, async (req, res) => {
    try {
        const { postId } = req.params;

        if (!isValidId(postId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid post ID."
            });
        }

        const post = await Post.findById(postId);

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        await User.findByIdAndUpdate(
            req.user._id,
            {
                $addToSet: {
                    savedPosts: post._id
                }
            },
            {
                runValidators: true
            }
        );

        res.status(200).json({
            success: true,
            message: "Post saved successfully.",
            isSaved: true
        });
    } catch (error) {
        console.error("Save Post Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to save post."
        });
    }
});


// DELETE /api/users/saved-posts/:postId

router.delete("/saved-posts/:postId", protect, async (req, res) => {
    try {
        const { postId } = req.params;

        if (!isValidId(postId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid post ID."
            });
        }

        await User.findByIdAndUpdate(
            req.user._id,
            {
                $pull: {
                    savedPosts: postId
                }
            }
        );

        res.status(200).json({
            success: true,
            message: "Post removed from saved posts.",
            isSaved: false
        });
    } catch (error) {
        console.error("Remove Saved Post Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to remove saved post."
        });
    }
});


// ==========================================
// GET /api/users/search?q=keyword
// Search Users + Follow Status
// ==========================================

router.get("/search", protect, async (req, res) => {
    try {
        const searchTerm = req.query.q;

        if (
            typeof searchTerm !== "string" ||
            searchTerm.trim().length < 2
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter at least 2 characters to search."
            });
        }

        const escapedSearch = searchTerm
            .trim()
            .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        const users = await User.find({
            _id: { $ne: req.user._id },
            isActive: true,
            $or: [
                { name: { $regex: escapedSearch, $options: "i" } },
                { username: { $regex: escapedSearch, $options: "i" } }
            ]
        })
            .select("name username profilePicture bio isPrivate followRequests")
            .limit(20);

        const usersWithFollowStatus = users.map(user => {
            const isFollowing = req.user.following.some(
                id => id.toString() === user._id.toString()
            );

            const isRequested = user.followRequests.some(
                id => id.toString() === req.user._id.toString()
            );

            return {
                _id: user._id,
                name: user.name,
                username: user.username,
                profilePicture: user.profilePicture,
                bio: user.bio,
                isPrivate: user.isPrivate,
                isFollowing,
                isRequested
            };
        });

        res.status(200).json({
            success: true,
            totalUsers: usersWithFollowStatus.length,
            users: usersWithFollowStatus
        });
    } catch (error) {
        console.error("Search Users Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to search users."
        });
    }
});


// ==========================================
// SETTINGS API
// ==========================================

// GET /api/users/settings

router.get("/settings", protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id)
            .select(
                "name username email bio profilePicture isPrivate activityStatus notificationPreferences theme"
            );

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        return res.status(200).json({
            success: true,
            settings: {
                account: {
                    name: user.name,
                    username: user.username,
                    email: user.email,
                    bio: user.bio,
                    profilePicture: user.profilePicture
                },
                privacy: {
                    isPrivate: user.isPrivate,
                    activityStatus: user.activityStatus
                },
                notifications: user.notificationPreferences,
                appearance: {
                    theme: user.theme
                }
            }
        });
    } catch (error) {
        console.error("Get Settings Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to load settings."
        });
    }
});


// PUT /api/users/settings

router.put("/settings", protect, async (req, res) => {
    try {
        const {
            isPrivate,
            activityStatus,
            notificationPreferences,
            theme
        } = req.body;

        const user = await User.findById(req.user._id);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        if (isPrivate !== undefined && typeof isPrivate !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "Invalid private account setting."
            });
        }

        if (
            activityStatus !== undefined &&
            typeof activityStatus !== "boolean"
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid activity status setting."
            });
        }

        if (typeof isPrivate === "boolean") {
            user.isPrivate = isPrivate;
        }

        if (typeof activityStatus === "boolean") {
            user.activityStatus = activityStatus;
        }

        if (notificationPreferences !== undefined) {
            if (
                !notificationPreferences ||
                typeof notificationPreferences !== "object" ||
                Array.isArray(notificationPreferences)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid notification preferences."
                });
            }

            const allowedPreferences = [
                "likes",
                "comments",
                "follows",
                "messages"
            ];

            if (!user.notificationPreferences) {
                user.notificationPreferences = {
                    likes: true,
                    comments: true,
                    follows: true,
                    messages: true
                };
            }

            for (const key of allowedPreferences) {
                if (typeof notificationPreferences[key] === "boolean") {
                    user.notificationPreferences[key] =
                        notificationPreferences[key];
                }
            }
        }

        if (theme !== undefined) {
            if (!["dark", "light"].includes(theme)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid theme selected."
                });
            }

            user.theme = theme;
        }

        await user.save();

        return res.status(200).json({
            success: true,
            message: "Settings updated successfully.",
            settings: {
                privacy: {
                    isPrivate: user.isPrivate,
                    activityStatus: user.activityStatus
                },
                notifications: user.notificationPreferences,
                appearance: {
                    theme: user.theme
                }
            }
        });
    } catch (error) {
        console.error("Update Settings Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update settings."
        });
    }
});


// ==========================================
// CHANGE PASSWORD
// PUT /api/users/change-password
// ==========================================

router.put("/change-password", protect, async (req, res) => {
    try {
        const {
            currentPassword,
            newPassword,
            confirmPassword
        } = req.body;

        if (!currentPassword || !newPassword || !confirmPassword) {
            return res.status(400).json({
                success: false,
                message: "All password fields are required."
            });
        }

        if (newPassword.length < 8) {
            return res.status(400).json({
                success: false,
                message: "New password must contain at least 8 characters."
            });
        }

        if (newPassword !== confirmPassword) {
            return res.status(400).json({
                success: false,
                message: "New passwords do not match."
            });
        }

        const user = await User.findById(req.user._id)
            .select("+password");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const isPasswordCorrect =
            await user.comparePassword(currentPassword);

        if (!isPasswordCorrect) {
            return res.status(400).json({
                success: false,
                message: "Current password is incorrect."
            });
        }

        user.password = newPassword;
        await user.save();

        return res.status(200).json({
            success: true,
            message: "Password changed successfully."
        });
    } catch (error) {
        console.error("Change Password Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to change password."
        });
    }
});


// ==========================================
// GET /api/users/blocked-users
// ==========================================

router.get("/blocked-users", protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id)
            .populate(
                "blockedUsers",
                "name username profilePicture"
            );

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        return res.status(200).json({
            success: true,
            blockedUsers: user.blockedUsers || []
        });
    } catch (error) {
        console.error("Get Blocked Users Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to load blocked users."
        });
    }
});


// ==========================================
// GET /api/users/follow-requests
// Fetch Incoming Follow Requests
// IMPORTANT: Keep ABOVE /:id
// ==========================================

router.get("/follow-requests", protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id)
            .populate(
                "followRequests",
                "name username profilePicture bio"
            );

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        return res.status(200).json({
            success: true,
            totalRequests: user.followRequests.length,
            requests: user.followRequests
        });
    } catch (error) {
        console.error("Follow Requests Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch follow requests."
        });
    }
});


// ==========================================
// PUT /api/users/:id/follow
// Follow / Unfollow / Send / Cancel Request
// ==========================================

router.put("/:id/follow", protect, async (req, res) => {
    try {
        const targetUserId = req.params.id;
        const currentUserId = req.user._id;

        if (!isValidId(targetUserId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        if (targetUserId === currentUserId.toString()) {
            return res.status(400).json({
                success: false,
                message: "You cannot follow yourself."
            });
        }

        const [currentUser, targetUser] = await Promise.all([
            User.findById(currentUserId),
            User.findById(targetUserId)
        ]);

        if (!currentUser || !targetUser || !targetUser.isActive) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const isBlocked =
            currentUser.blockedUsers.some(
                id => id.toString() === targetUserId
            ) ||
            targetUser.blockedUsers.some(
                id => id.toString() === currentUserId.toString()
            );

        if (isBlocked) {
            return res.status(403).json({
                success: false,
                message: "You cannot follow this user."
            });
        }

        const alreadyFollowing = currentUser.following.some(
            id => id.toString() === targetUserId
        );

        const alreadyRequested = targetUser.followRequests.some(
            id => id.toString() === currentUserId.toString()
        );

        // UNFOLLOW
        if (alreadyFollowing) {
            currentUser.following.pull(targetUserId);
            targetUser.followers.pull(currentUserId);

            await Promise.all([
                currentUser.save(),
                targetUser.save()
            ]);

            return res.status(200).json({
                success: true,
                message: "User unfollowed successfully.",
                isFollowing: false,
                isRequested: false,
                followersCount: targetUser.followers.length,
                followingCount: currentUser.following.length
            });
        }

        // CANCEL REQUEST
        if (alreadyRequested) {
            targetUser.followRequests.pull(currentUserId);

            await targetUser.save();

            await Notification.deleteMany({
                sender: currentUserId,
                recipient: targetUserId,
                type: "follow_request"
            });

            return res.status(200).json({
                success: true,
                message: "Follow request cancelled.",
                isFollowing: false,
                isRequested: false,
                followersCount: targetUser.followers.length
            });
        }

        // PRIVATE ACCOUNT: SEND REQUEST
        if (targetUser.isPrivate) {
            targetUser.followRequests.addToSet(currentUserId);

            await targetUser.save();

            if (targetUser.notificationPreferences?.follows !== false) {
                await Notification.create({
                    sender: currentUserId,
                    recipient: targetUserId,
                    type: "follow_request",
                    message: `${currentUser.name} requested to follow you.`
                });
            }

            return res.status(200).json({
                success: true,
                message: "Follow request sent successfully.",
                isFollowing: false,
                isRequested: true,
                followersCount: targetUser.followers.length
            });
        }

        // PUBLIC ACCOUNT: DIRECT FOLLOW
        currentUser.following.addToSet(targetUserId);
        targetUser.followers.addToSet(currentUserId);

        await Promise.all([
            currentUser.save(),
            targetUser.save()
        ]);

        if (targetUser.notificationPreferences?.follows !== false) {
            await Notification.create({
                sender: currentUserId,
                recipient: targetUserId,
                type: "follow",
                message: `${currentUser.name} started following you.`
            });
        }

        return res.status(200).json({
            success: true,
            message: "User followed successfully.",
            isFollowing: true,
            isRequested: false,
            followersCount: targetUser.followers.length,
            followingCount: currentUser.following.length
        });

    } catch (error) {
        console.error("Follow System Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to process follow request."
        });
    }
});


// ==========================================
// PUT /api/users/:id/accept-request
// Accept Follow Request
// ==========================================

router.put("/:id/accept-request", protect, async (req, res) => {
    try {
        const requesterId = req.params.id;
        const ownerId = req.user._id;

        if (!isValidId(requesterId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        if (requesterId === ownerId.toString()) {
            return res.status(400).json({
                success: false,
                message: "Invalid follow request."
            });
        }

        const [owner, requester] = await Promise.all([
            User.findById(ownerId),
            User.findById(requesterId)
        ]);

        if (!owner || !requester) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const hasRequest = owner.followRequests.some(
            id => id.toString() === requesterId
        );

        if (!hasRequest) {
            return res.status(404).json({
                success: false,
                message: "Follow request not found."
            });
        }

        const isBlocked =
            owner.blockedUsers.some(
                id => id.toString() === requesterId
            ) ||
            requester.blockedUsers.some(
                id => id.toString() === ownerId.toString()
            );

        if (isBlocked) {
            owner.followRequests.pull(requesterId);
            await owner.save();

            return res.status(403).json({
                success: false,
                message: "Cannot accept this request."
            });
        }

        owner.followRequests.pull(requesterId);
        owner.followers.addToSet(requesterId);
        requester.following.addToSet(ownerId);

        await Promise.all([
            owner.save(),
            requester.save()
        ]);

        await Notification.deleteMany({
            sender: requesterId,
            recipient: ownerId,
            type: "follow_request"
        });

        if (requester.notificationPreferences?.follows !== false) {
            await Notification.create({
                sender: ownerId,
                recipient: requesterId,
                type: "follow_accepted",
                message: `${owner.name} accepted your follow request.`
            });
        }

        return res.status(200).json({
            success: true,
            message: "Follow request accepted successfully.",
            isFollowing: true,
            isRequested: false,
            followersCount: owner.followers.length
        });

    } catch (error) {
        console.error("Accept Follow Request Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to accept follow request."
        });
    }
});


// ==========================================
// PUT /api/users/:id/reject-request
// Reject Follow Request
// ==========================================

router.put("/:id/reject-request", protect, async (req, res) => {
    try {
        const requesterId = req.params.id;
        const ownerId = req.user._id;

        if (!isValidId(requesterId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        const owner = await User.findById(ownerId);

        if (!owner) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const hasRequest = owner.followRequests.some(
            id => id.toString() === requesterId
        );

        if (!hasRequest) {
            return res.status(404).json({
                success: false,
                message: "Follow request not found."
            });
        }

        owner.followRequests.pull(requesterId);

        await owner.save();

        await Notification.deleteMany({
            sender: requesterId,
            recipient: ownerId,
            type: "follow_request"
        });

        return res.status(200).json({
            success: true,
            message: "Follow request rejected successfully."
        });

    } catch (error) {
        console.error("Reject Follow Request Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to reject follow request."
        });
    }
});


// ==========================================
// GET /api/users/:id
// Fetch User Profile + Privacy Status
// ==========================================

router.get("/:id", protect, async (req, res) => {
    try {
        const userId = req.params.id;
        const currentUserId = req.user._id.toString();

        if (!isValidId(userId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        const user = await User.findById(userId)
            .select(
                "name username profilePicture coverPicture bio followers following followRequests isPrivate isActive"
            );

        if (!user || !user.isActive) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const isOwner = currentUserId === userId;

        const isFollowing = req.user.following.some(
            id => id.toString() === userId
        );

        const isRequested = user.followRequests.some(
            id => id.toString() === currentUserId
        );

        const isBlocked =
            req.user.blockedUsers.some(
                id => id.toString() === userId
            );

        if (isBlocked) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const canViewContent =
            isOwner || !user.isPrivate || isFollowing;

        return res.status(200).json({
            success: true,
            message: "Profile fetched successfully.",
            user: {
                id: user._id,
                name: user.name,
                username: user.username,
                profilePicture: user.profilePicture,
                coverPicture: user.coverPicture,
                bio: user.bio,
                followers: user.followers.length,
                following: user.following.length,
                isPrivate: user.isPrivate,
                isOwner,
                isFollowing,
                isRequested,
                canViewContent
            }
        });

    } catch (error) {
        console.error("Public Profile Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch profile."
        });
    }
});


// ==========================================
// GET /api/users/:id/followers
// Private Account Access Control
// ==========================================

router.get("/:id/followers", protect, async (req, res) => {
    try {
        const userId = req.params.id;

        if (!isValidId(userId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        const user = await User.findById(userId);

        if (!user || !user.isActive) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const isOwner = userId === req.user._id.toString();

        const isFollowing = req.user.following.some(
            id => id.toString() === userId
        );

        if (user.isPrivate && !isOwner && !isFollowing) {
            return res.status(403).json({
                success: false,
                message: "Only approved followers can view this list."
            });
        }

        await user.populate(
            "followers",
            "name username profilePicture bio"
        );

        return res.status(200).json({
            success: true,
            followersCount: user.followers.length,
            followers: user.followers
        });

    } catch (error) {
        console.error("Get Followers Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch followers."
        });
    }
});


// ==========================================
// GET /api/users/:id/following
// Private Account Access Control
// ==========================================

router.get("/:id/following", protect, async (req, res) => {
    try {
        const userId = req.params.id;

        if (!isValidId(userId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        const user = await User.findById(userId);

        if (!user || !user.isActive) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const isOwner = userId === req.user._id.toString();

        const isFollowing = req.user.following.some(
            id => id.toString() === userId
        );

        if (user.isPrivate && !isOwner && !isFollowing) {
            return res.status(403).json({
                success: false,
                message: "Only approved followers can view this list."
            });
        }

        await user.populate(
            "following",
            "name username profilePicture bio"
        );

        return res.status(200).json({
            success: true,
            followingCount: user.following.length,
            following: user.following
        });

    } catch (error) {
        console.error("Get Following Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch following list."
        });
    }
});


module.exports = router;
