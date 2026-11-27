
const express = require("express");
const protect = require("../middleware/authMiddleware");
const Post = require("../models/Post");
const User = require("../models/User");
const Notification = require("../models/Notification");
const upload = require("../middleware/uploadMiddleware");
const mongoose = require("mongoose");

const router = express.Router();


// ==========================================
// HELPER: VALIDATE MONGODB OBJECT ID
// ==========================================

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);


// ==========================================
// HELPER: CHECK POST PRIVACY
// ==========================================

const canAccessPost = async (post, currentUserId) => {
    if (!post || !currentUserId) {
        return false;
    }

    const ownerId = post.user?._id || post.user;

    // Account owner can always access own post.
    if (ownerId.toString() === currentUserId.toString()) {
        return true;
    }

    const owner = await User.findById(ownerId)
        .select("isPrivate followers");

    if (!owner) {
        return false;
    }

    // Public account posts are visible to everyone.
    if (owner.isPrivate !== true) {
        return true;
    }

    // Private account posts are visible only to approved followers.
    return owner.followers.some(
        followerId =>
            followerId.toString() === currentUserId.toString()
    );
};


// ==========================================
// HELPER: POPULATE POST DETAILS
// ==========================================

const populatePostDetails = (query) => {
    return query
        .populate("user", "name username profilePicture")
        .populate("likes", "name username profilePicture")
        .populate("comments.user", "name username profilePicture")
        .populate(
            "comments.replies.user",
            "name username profilePicture"
        );
};


// ==========================================
// HELPER: SEND PRIVATE ACCOUNT ACCESS ERROR
// ==========================================

const privateAccountResponse = (res) => {
    return res.status(403).json({
        success: false,
        message: "This account is private. Follow this account to view its posts."
    });
};


// ==========================================
// CREATE A NEW POST
// POST /api/posts
// ==========================================

router.post(
    "/",
    protect,
    (req, res, next) => {
        upload.single("image")(req, res, (error) => {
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
            const caption = req.body.caption
                ? req.body.caption.trim()
                : "";

            if (caption.length > 2200) {
                return res.status(400).json({
                    success: false,
                    message: "Caption cannot exceed 2200 characters."
                });
            }

            if (!caption && !req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Please add a caption or an image."
                });
            }

            const image = req.file
                ? `/uploads/${req.file.filename}`
                : "";

            const post = await Post.create({
                user: req.user._id,
                caption,
                image
            });

            await post.populate(
                "user",
                "name username profilePicture"
            );

            return res.status(201).json({
                success: true,
                message: "Post created successfully!",
                post
            });
        } catch (error) {
            console.error("Create Post Error:", error.message);

            return res.status(500).json({
                success: false,
                message: "Failed to create post."
            });
        }
    }
);


// ==========================================
// GET POSTS BY USER ID
// GET /api/posts/user/:userId
// ==========================================

router.get("/user/:userId", protect, async (req, res) => {
    try {
        const { userId } = req.params;

        if (!isValidId(userId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        const profileUser = await User.findById(userId)
            .select("isPrivate followers");

        if (!profileUser) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        // Check whether the current user can view this account's posts.
        const isOwner =
            profileUser._id.toString() === req.user._id.toString();

        const isFollowing = profileUser.followers.some(
            followerId =>
                followerId.toString() === req.user._id.toString()
        );

        if (
            profileUser.isPrivate === true &&
            !isOwner &&
            !isFollowing
        ) {
            return privateAccountResponse(res);
        }

        const posts = await populatePostDetails(
            Post.find({ user: userId })
        ).sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            totalPosts: posts.length,
            posts
        });
    } catch (error) {
        console.error("Get User Posts Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch user posts."
        });
    }
});


// ==========================================
// GET MY POSTS
// GET /api/posts/my-posts
// ==========================================

router.get("/my-posts", protect, async (req, res) => {
    try {
        const posts = await populatePostDetails(
            Post.find({ user: req.user._id })
        ).sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            totalPosts: posts.length,
            posts
        });
    } catch (error) {
        console.error("Get My Posts Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch your posts."
        });
    }
});


// ==========================================
// GET ALL ACCESSIBLE POSTS
// GET /api/posts
// ==========================================

router.get("/", protect, async (req, res) => {
    try {
        // Find accounts whose posts the current user is allowed to see:
        // 1. Public accounts
        // 2. Current user's own account
        // 3. Private accounts followed by the current user

        const accessibleUsers = await User.find({
            $or: [
                { isPrivate: { $ne: true } },
                { _id: req.user._id },
                { followers: req.user._id }
            ]
        }).select("_id");

        const accessibleUserIds = accessibleUsers.map(
            user => user._id
        );

        const posts = await populatePostDetails(
            Post.find({
                user: { $in: accessibleUserIds }
            })
        ).sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            totalPosts: posts.length,
            posts
        });
    } catch (error) {
        console.error("Get Posts Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch posts."
        });
    }
});


// ==========================================
// GET USERS WHO LIKED A POST
// GET /api/posts/:id/likes
// ==========================================

router.get("/:id/likes", protect, async (req, res) => {
    try {
        const { id } = req.params;

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid post ID."
            });
        }

        const post = await Post.findById(id);

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        const allowed = await canAccessPost(
            post,
            req.user._id
        );

        if (!allowed) {
            return privateAccountResponse(res);
        }

        await post.populate(
            "likes",
            "name username profilePicture"
        );

        return res.status(200).json({
            success: true,
            totalLikes: post.likes.length,
            users: post.likes
        });
    } catch (error) {
        console.error("Get Post Likes Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch users who liked this post."
        });
    }
});


// ==========================================
// LIKE OR UNLIKE A POST
// PUT /api/posts/:id/like
// ==========================================

router.put("/:id/like", protect, async (req, res) => {
    try {
        const { id } = req.params;

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid post ID."
            });
        }

        const post = await Post.findById(id);

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        const allowed = await canAccessPost(
            post,
            req.user._id
        );

        if (!allowed) {
            return privateAccountResponse(res);
        }

        const userId = req.user._id;

        const alreadyLiked = post.likes.some(
            likeId => likeId.toString() === userId.toString()
        );

        if (alreadyLiked) {
            post.likes.pull(userId);
        } else {
            post.likes.addToSet(userId);
        }

        await post.save();

        // CREATE LIKE NOTIFICATION
        // No notification for own post or unlike.
        // Respect recipient's notification preference.

        if (
            !alreadyLiked &&
            post.user.toString() !== userId.toString()
        ) {
            const postOwner = await User.findById(post.user)
                .select("notificationPreferences");

            if (
                postOwner?.notificationPreferences?.likes !== false
            ) {
                await Notification.create({
                    sender: userId,
                    recipient: post.user,
                    type: "like",
                    post: post._id,
                    message: `${req.user.name} liked your post.`
                });
            }
        }

        return res.status(200).json({
            success: true,
            message: alreadyLiked
                ? "Post unliked successfully!"
                : "Post liked successfully!",
            likesCount: post.likes.length,
            isLiked: !alreadyLiked
        });
    } catch (error) {
        console.error("Like Post Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to like or unlike post."
        });
    }
});


// ==========================================
// DELETE OWN POST
// DELETE /api/posts/:id
// ==========================================

router.delete("/:id", protect, async (req, res) => {
    try {
        const { id } = req.params;

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid post ID."
            });
        }

        const post = await Post.findById(id);

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        if (
            post.user.toString() !== req.user._id.toString()
        ) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to delete this post."
            });
        }

        await post.deleteOne();

        return res.status(200).json({
            success: true,
            message: "Post deleted successfully!"
        });
    } catch (error) {
        console.error("Delete Post Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to delete post."
        });
    }
});


// ==========================================
// ADD COMMENT
// POST /api/posts/:id/comments
// ==========================================

router.post("/:id/comments", protect, async (req, res) => {
    try {
        const { id } = req.params;
        const { text } = req.body;

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid post ID."
            });
        }

        if (
            !text ||
            typeof text !== "string" ||
            !text.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Comment cannot be empty."
            });
        }

        if (text.trim().length > 500) {
            return res.status(400).json({
                success: false,
                message: "Comment cannot exceed 500 characters."
            });
        }

        const post = await Post.findById(id);

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        const allowed = await canAccessPost(
            post,
            req.user._id
        );

        if (!allowed) {
            return privateAccountResponse(res);
        }

        post.comments.push({
            user: req.user._id,
            text: text.trim()
        });

        await post.save();

        await post.populate(
            "comments.user",
            "name username profilePicture"
        );

        const newComment =
            post.comments[post.comments.length - 1];

        // CREATE COMMENT NOTIFICATION
        // No notification for own post.
        // Respect recipient's notification preference.

        if (
            post.user.toString() !== req.user._id.toString()
        ) {
            const postOwner = await User.findById(post.user)
                .select("notificationPreferences");

            if (
                postOwner?.notificationPreferences?.comments !== false
            ) {
                await Notification.create({
                    sender: req.user._id,
                    recipient: post.user,
                    type: "comment",
                    post: post._id,
                    message: `${req.user.name} commented on your post.`
                });
            }
        }

        return res.status(201).json({
            success: true,
            message: "Comment added successfully!",
            comment: newComment,
            commentsCount: post.comments.length
        });
    } catch (error) {
        console.error("Add Comment Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to add comment."
        });
    }
});


// ==========================================
// ADD REPLY TO A COMMENT
// POST /api/posts/:postId/comments/:commentId/replies
// ==========================================

router.post(
    "/:postId/comments/:commentId/replies",
    protect,
    async (req, res) => {
        try {
            const { text } = req.body;
            const { postId, commentId } = req.params;

            if (
                !isValidId(postId) ||
                !isValidId(commentId)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid post or comment ID."
                });
            }

            if (
                !text ||
                typeof text !== "string" ||
                !text.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Reply cannot be empty."
                });
            }

            if (text.trim().length > 500) {
                return res.status(400).json({
                    success: false,
                    message: "Reply cannot exceed 500 characters."
                });
            }

            const post = await Post.findById(postId);

            if (!post) {
                return res.status(404).json({
                    success: false,
                    message: "Post not found."
                });
            }

            const allowed = await canAccessPost(
                post,
                req.user._id
            );

            if (!allowed) {
                return privateAccountResponse(res);
            }

            const comment = post.comments.id(commentId);

            if (!comment) {
                return res.status(404).json({
                    success: false,
                    message: "Comment not found."
                });
            }

            comment.replies.push({
                user: req.user._id,
                text: text.trim()
            });

            await post.save();

            const updatedPost = await Post.findById(postId)
                .populate(
                    "comments.user",
                    "name username profilePicture"
                )
                .populate(
                    "comments.replies.user",
                    "name username profilePicture"
                );

            const updatedComment =
                updatedPost.comments.id(commentId);

            const newReply =
                updatedComment.replies[
                    updatedComment.replies.length - 1
                ];

            return res.status(201).json({
                success: true,
                message: "Reply added successfully!",
                reply: newReply
            });
        } catch (error) {
            console.error("Add Reply Error:", error.message);

            return res.status(500).json({
                success: false,
                message: "Failed to add reply."
            });
        }
    }
);


// ==========================================
// DELETE OWN COMMENT
// DELETE /api/posts/:postId/comments/:commentId
// ==========================================

router.delete(
    "/:postId/comments/:commentId",
    protect,
    async (req, res) => {
        try {
            const { postId, commentId } = req.params;

            if (
                !isValidId(postId) ||
                !isValidId(commentId)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid post or comment ID."
                });
            }

            const post = await Post.findById(postId);

            if (!post) {
                return res.status(404).json({
                    success: false,
                    message: "Post not found."
                });
            }

            const allowed = await canAccessPost(
                post,
                req.user._id
            );

            if (!allowed) {
                return privateAccountResponse(res);
            }

            const comment = post.comments.id(commentId);

            if (!comment) {
                return res.status(404).json({
                    success: false,
                    message: "Comment not found."
                });
            }

            if (
                comment.user.toString() !==
                req.user._id.toString()
            ) {
                return res.status(403).json({
                    success: false,
                    message: "You are not authorized to delete this comment."
                });
            }

            comment.deleteOne();

            await post.save();

            return res.status(200).json({
                success: true,
                message: "Comment deleted successfully!",
                commentsCount: post.comments.length
            });
        } catch (error) {
            console.error("Delete Comment Error:", error.message);

            return res.status(500).json({
                success: false,
                message: "Failed to delete comment."
            });
        }
    }
);


module.exports = router;
