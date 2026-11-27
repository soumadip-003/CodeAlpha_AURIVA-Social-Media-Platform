const express = require("express");
const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");

const protect = require("../middleware/authMiddleware");
const uploadReel = require("../middleware/reelUploadMiddleware");

const Reel = require("../models/Reel");
const User = require("../models/User");
const Notification = require("../models/Notification");

const router = express.Router();


// ==========================================
// HELPER: VALIDATE MONGODB OBJECT ID
// ==========================================

const isValidId = id => mongoose.Types.ObjectId.isValid(id);


// ==========================================
// HELPER: POPULATE REEL DETAILS
// ==========================================

const populateReel = query => {
    return query
        .populate("user", "name username profilePicture")
        .populate("likes", "name username profilePicture")
        .populate("comments.user", "name username profilePicture")
        .populate("comments.replies.user", "name username profilePicture");
};


// ==========================================
// HELPER: CHECK PRIVATE ACCOUNT ACCESS
// ==========================================

const checkReelAccess = async (viewerId, ownerId) => {
    try {
        const viewerIdString = viewerId.toString();
        const ownerIdString = ownerId.toString();

        // Account owner can always access own content.
        if (viewerIdString === ownerIdString) {
            return {
                allowed: true,
                reason: "owner"
            };
        }

        const [owner, viewer] = await Promise.all([
            User.findById(ownerId)
                .select("isPrivate followers blockedUsers"),

            User.findById(viewerId)
                .select("blockedUsers")
        ]);

        if (!owner || !viewer) {
            return {
                allowed: false,
                reason: "user_not_found"
            };
        }

        // Check whether either user has blocked the other.
        const ownerBlockedViewer = (owner.blockedUsers || []).some(
            id => id.toString() === viewerIdString
        );

        const viewerBlockedOwner = (viewer.blockedUsers || []).some(
            id => id.toString() === ownerIdString
        );

        if (ownerBlockedViewer || viewerBlockedOwner) {
            return {
                allowed: false,
                reason: "blocked"
            };
        }

        // Public account content is visible to everyone.
        if (owner.isPrivate !== true) {
            return {
                allowed: true,
                reason: "public"
            };
        }

        // Private account content is visible only to approved followers.
        const isApprovedFollower = (owner.followers || []).some(
            id => id.toString() === viewerIdString
        );

        if (isApprovedFollower) {
            return {
                allowed: true,
                reason: "follower"
            };
        }

        return {
            allowed: false,
            reason: "private"
        };
    } catch (error) {
        console.error("Check Reel Access Error:", error);

        return {
            allowed: false,
            reason: "error"
        };
    }
};


// ==========================================
// HELPER: GET USERS WHOSE REELS VIEWER CAN SEE
// ==========================================

const getAccessibleUserIds = async viewerId => {
    const viewer = await User.findById(viewerId)
        .select("blockedUsers");

    if (!viewer) {
        return [];
    }

    const blockedUserIds = (viewer.blockedUsers || []).map(
        id => new mongoose.Types.ObjectId(id)
    );

    const users = await User.find({
        $and: [
            {
                $or: [
                    { isPrivate: { $ne: true } },
                    { _id: viewerId },
                    { followers: viewerId }
                ]
            },

            // Do not show content from accounts that blocked the viewer.
            {
                blockedUsers: {
                    $ne: viewerId
                }
            },

            // Do not show content from accounts blocked by the viewer.
            {
                _id: {
                    $nin: blockedUserIds
                }
            }
        ]
    }).select("_id");

    return users.map(user => user._id);
};


// ==========================================
// HELPER: SEND REEL ACCESS ERROR
// ==========================================

const sendReelAccessError = (res, access) => {
    if (access.reason === "blocked") {
        return res.status(403).json({
            success: false,
            message: "You cannot access this reel."
        });
    }

    if (access.reason === "private") {
        return res.status(403).json({
            success: false,
            message: "This account is private. Follow request must be accepted to view reels."
        });
    }

    return res.status(404).json({
        success: false,
        message: "Reel owner not found."
    });
};


// ==========================================
// CREATE / UPLOAD REEL
// POST /api/reels
// ==========================================

router.post(
    "/",
    protect,
    (req, res, next) => {
        uploadReel.single("video")(req, res, err => {
            if (err) {
                return res.status(400).json({
                    success: false,
                    message: err.message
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
                    message: "Please select a video."
                });
            }

            const caption = (
                typeof req.body.caption === "string"
                    ? req.body.caption
                    : ""
            ).trim();

            if (caption.length > 2200) {
                return res.status(400).json({
                    success: false,
                    message: "Caption cannot exceed 2200 characters."
                });
            }

            const hashtags = [
                ...new Set(
                    (caption.match(/#[a-zA-Z0-9_]+/g) || [])
                        .map(tag => tag.toLowerCase())
                )
            ];

            const reel = await Reel.create({
                user: req.user._id,
                video: `/uploads/reels/${req.file.filename}`,
                caption,
                hashtags
            });

            const populatedReel = await populateReel(
                Reel.findById(reel._id)
            );

            return res.status(201).json({
                success: true,
                message: "Reel uploaded successfully.",
                reel: populatedReel
            });
        } catch (error) {
            if (req.file) {
                const filePath = path.join(
                    __dirname,
                    "../uploads/reels",
                    req.file.filename
                );

                if (fs.existsSync(filePath)) {
                    fs.unlinkSync(filePath);
                }
            }

            console.error("Create Reel Error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to upload reel.",
                error: error.message
            });
        }
    }
);


// ==========================================
// GET REELS WITH CURSOR PAGINATION
// GET /api/reels?limit=5
// GET /api/reels?before=REEL_ID
// GET /api/reels?after=REEL_ID
// ==========================================

router.get("/", protect, async (req, res) => {
    try {
        const limit = Math.min(
            Math.max(parseInt(req.query.limit, 10) || 5, 1),
            10
        );

        const before = req.query.before;
        const after = req.query.after;

        if (before && after) {
            return res.status(400).json({
                success: false,
                message: "Use either before or after, not both."
            });
        }

        // Only fetch reels from accounts this user is allowed to see.
        const accessibleUserIds = await getAccessibleUserIds(
            req.user._id
        );

        if (!accessibleUserIds.length) {
            return res.status(200).json({
                success: true,
                totalReels: 0,
                hasMore: false,
                direction: "initial",
                nextCursor: null,
                latestCursor: null,
                reels: []
            });
        }

        let cursorFilter = {};

        let sort = {
            createdAt: -1,
            _id: -1
        };

        let direction = "initial";

        if (before) {
            if (!isValidId(before)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid pagination cursor."
                });
            }

            const cursorReel = await Reel.findById(before)
                .select("createdAt");

            if (!cursorReel) {
                return res.status(200).json({
                    success: true,
                    totalReels: 0,
                    hasMore: false,
                    direction: "before",
                    nextCursor: null,
                    latestCursor: null,
                    reels: []
                });
            }

            cursorFilter = {
                $or: [
                    {
                        createdAt: {
                            $lt: cursorReel.createdAt
                        }
                    },
                    {
                        createdAt: cursorReel.createdAt,
                        _id: {
                            $lt: cursorReel._id
                        }
                    }
                ]
            };

            direction = "before";
        }

        if (after) {
            if (!isValidId(after)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid pagination cursor."
                });
            }

            const cursorReel = await Reel.findById(after)
                .select("createdAt");

            if (!cursorReel) {
                return res.status(200).json({
                    success: true,
                    totalReels: 0,
                    hasMore: false,
                    direction: "after",
                    nextCursor: null,
                    latestCursor: null,
                    reels: []
                });
            }

            cursorFilter = {
                $or: [
                    {
                        createdAt: {
                            $gt: cursorReel.createdAt
                        }
                    },
                    {
                        createdAt: cursorReel.createdAt,
                        _id: {
                            $gt: cursorReel._id
                        }
                    }
                ]
            };

            sort = {
                createdAt: 1,
                _id: 1
            };

            direction = "after";
        }

        // Combine privacy filter and cursor filter.
        const filter = {
            user: {
                $in: accessibleUserIds
            }
        };

        if (Object.keys(cursorFilter).length) {
            filter.$and = [cursorFilter];
        }

        const results = await populateReel(
            Reel.find(filter)
                .sort(sort)
                .limit(limit + 1)
        );

        const hasMore = results.length > limit;

        let reels = results.slice(0, limit);

        if (direction === "after") {
            reels.reverse();
        }

        return res.status(200).json({
            success: true,
            totalReels: reels.length,
            hasMore,
            direction,

            nextCursor: reels.length
                ? reels[reels.length - 1]._id
                : null,

            latestCursor: reels.length
                ? reels[0]._id
                : null,

            reels
        });
    } catch (error) {
        console.error("Fetch Reels Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch reels.",
            error: error.message
        });
    }
});


// ==========================================
// GET REELS OF A SPECIFIC USER
// GET /api/reels/user/:userId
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

        const access = await checkReelAccess(
            req.user._id,
            userId
        );

        if (!access.allowed) {
            return sendReelAccessError(res, access);
        }

        const reels = await populateReel(
            Reel.find({
                user: userId
            }).sort({
                createdAt: -1,
                _id: -1
            })
        );

        return res.status(200).json({
            success: true,
            totalReels: reels.length,
            reels
        });
    } catch (error) {
        console.error("Fetch User Reels Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch user reels.",
            error: error.message
        });
    }
});


// ==========================================
// GET SINGLE REEL + INCREMENT VIEWS
// GET /api/reels/:id
// ==========================================

router.get("/:id", protect, async (req, res) => {
    try {
        const { id } = req.params;

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid reel ID."
            });
        }

        // Fetch reel first. Do not increment views before checking privacy.
        const existingReel = await Reel.findById(id);

        if (!existingReel) {
            return res.status(404).json({
                success: false,
                message: "Reel not found."
            });
        }

        const access = await checkReelAccess(
            req.user._id,
            existingReel.user
        );

        if (!access.allowed) {
            return sendReelAccessError(res, access);
        }

        // Increment views only after access is approved.
        const reel = await populateReel(
            Reel.findByIdAndUpdate(
                id,
                {
                    $inc: {
                        views: 1
                    }
                },
                {
                    new: true
                }
            )
        );

        if (!reel) {
            return res.status(404).json({
                success: false,
                message: "Reel not found."
            });
        }

        // Resolve liker documents explicitly for the details response.
        const likerIds = (reel.likes || []).map(
            like => like?._id || like
        );

        const likers = await User.find({
            _id: {
                $in: likerIds
            }
        })
            .select("name username profilePicture")
            .lean();

        const likersById = new Map(
            likers.map(liker => [
                String(liker._id),
                liker
            ])
        );

        const reelResponse = reel.toObject();

        reelResponse.likes = likerIds
            .map(id => likersById.get(String(id)))
            .filter(Boolean);

        return res.status(200).json({
            success: true,
            reel: reelResponse
        });
    } catch (error) {
        console.error("Fetch Single Reel Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch reel.",
            error: error.message
        });
    }
});


// ==========================================
// LIKE / UNLIKE REEL
// PUT /api/reels/:id/like
// ==========================================

router.put("/:id/like", protect, async (req, res) => {
    try {
        const { id } = req.params;

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid reel ID."
            });
        }

        const reel = await Reel.findById(id);

        if (!reel) {
            return res.status(404).json({
                success: false,
                message: "Reel not found."
            });
        }

        // Enforce privacy before allowing like or unlike.
        const access = await checkReelAccess(
            req.user._id,
            reel.user
        );

        if (!access.allowed) {
            return sendReelAccessError(res, access);
        }

        const userId = req.user._id;

        const alreadyLiked = reel.likes.some(
            likeId => likeId.toString() === userId.toString()
        );

        if (alreadyLiked) {
            reel.likes.pull(userId);
        } else {
            reel.likes.addToSet(userId);
        }

        await reel.save();

        // Create notification only for a new like on another user's reel.
        if (
            !alreadyLiked &&
            reel.user.toString() !== userId.toString()
        ) {
            const reelOwner = await User.findById(reel.user)
                .select("notificationPreferences");

            if (
                reelOwner?.notificationPreferences?.likes !== false
            ) {
                await Notification.create({
                    recipient: reel.user,
                    sender: userId,
                    type: "like",
                    message: "liked your reel",
                    post: reel._id
                });
            }
        }

        return res.status(200).json({
            success: true,
            isLiked: !alreadyLiked,
            likesCount: reel.likes.length
        });
    } catch (error) {
        console.error("Like Reel Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to like reel.",
            error: error.message
        });
    }
});


// ==========================================
// ADD COMMENT TO REEL
// POST /api/reels/:id/comments
// ==========================================

router.post("/:id/comments", protect, async (req, res) => {
    try {
        const { id } = req.params;

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid reel ID."
            });
        }

        const text = (
            typeof req.body.text === "string"
                ? req.body.text
                : ""
        ).trim();

        if (!text) {
            return res.status(400).json({
                success: false,
                message: "Comment cannot be empty."
            });
        }

        if (text.length > 500) {
            return res.status(400).json({
                success: false,
                message: "Comment cannot exceed 500 characters."
            });
        }

        const reel = await Reel.findById(id);

        if (!reel) {
            return res.status(404).json({
                success: false,
                message: "Reel not found."
            });
        }

        // Enforce privacy before allowing comments.
        const access = await checkReelAccess(
            req.user._id,
            reel.user
        );

        if (!access.allowed) {
            return sendReelAccessError(res, access);
        }

        reel.comments.push({
            user: req.user._id,
            text
        });

        await reel.save();

        // Create notification only for another user's reel.
        if (reel.user.toString() !== req.user._id.toString()) {
            const reelOwner = await User.findById(reel.user)
                .select("notificationPreferences");

            if (
                reelOwner?.notificationPreferences?.comments !== false
            ) {
                await Notification.create({
                    recipient: reel.user,
                    sender: req.user._id,
                    type: "comment",
                    message: "commented on your reel",
                    post: reel._id
                });
            }
        }

        const updatedReel = await populateReel(
            Reel.findById(reel._id)
        );

        return res.status(201).json({
            success: true,
            message: "Comment added successfully.",
            comments: updatedReel.comments
        });
    } catch (error) {
        console.error("Add Reel Comment Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to add comment.",
            error: error.message
        });
    }
});


// ==========================================
// ADD REPLY TO REEL COMMENT
// POST /api/reels/:reelId/comments/:commentId/replies
// ==========================================

router.post(
    "/:reelId/comments/:commentId/replies",
    protect,
    async (req, res) => {
        try {
            const { reelId, commentId } = req.params;

            if (
                !isValidId(reelId) ||
                !isValidId(commentId)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid reel or comment ID."
                });
            }

            const text = (
                typeof req.body.text === "string"
                    ? req.body.text
                    : ""
            ).trim();

            if (!text) {
                return res.status(400).json({
                    success: false,
                    message: "Reply cannot be empty."
                });
            }

            if (text.length > 500) {
                return res.status(400).json({
                    success: false,
                    message: "Reply cannot exceed 500 characters."
                });
            }

            const reel = await Reel.findById(reelId);

            if (!reel) {
                return res.status(404).json({
                    success: false,
                    message: "Reel not found."
                });
            }

            // Enforce privacy before allowing replies.
            const access = await checkReelAccess(
                req.user._id,
                reel.user
            );

            if (!access.allowed) {
                return sendReelAccessError(res, access);
            }

            const comment = reel.comments.id(commentId);

            if (!comment) {
                return res.status(404).json({
                    success: false,
                    message: "Comment not found."
                });
            }

            comment.replies.push({
                user: req.user._id,
                text
            });

            await reel.save();

            const updatedReel = await populateReel(
                Reel.findById(reelId)
            );

            return res.status(201).json({
                success: true,
                message: "Reply added successfully.",
                comments: updatedReel.comments
            });
        } catch (error) {
            console.error("Reply to Reel Comment Error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to add reply.",
                error: error.message
            });
        }
    }
);


// ==========================================
// DELETE OWN REEL
// DELETE /api/reels/:id
// ==========================================

router.delete("/:id", protect, async (req, res) => {
    try {
        const { id } = req.params;

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid reel ID."
            });
        }

        const reel = await Reel.findById(id);

        if (!reel) {
            return res.status(404).json({
                success: false,
                message: "Reel not found."
            });
        }

        if (
            reel.user.toString() !== req.user._id.toString()
        ) {
            return res.status(403).json({
                success: false,
                message: "You can only delete your own reels."
            });
        }

        const videoPath = path.join(
            __dirname,
            "../uploads/reels",
            path.basename(reel.video)
        );

        if (fs.existsSync(videoPath)) {
            fs.unlinkSync(videoPath);
        }

        await Reel.findByIdAndDelete(reel._id);

        return res.status(200).json({
            success: true,
            message: "Reel deleted successfully."
        });
    } catch (error) {
        console.error("Delete Reel Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete reel.",
            error: error.message
        });
    }
});


module.exports = router;