
const express = require("express");
const protect = require("../middleware/authMiddleware");

const Bookmark = require("../models/Bookmark");
const Post = require("../models/Post");

const ReelBookmark = require("../models/ReelBookmark");
const Reel = require("../models/Reel");

const router = express.Router();


// ==========================================
// SAVE / BOOKMARK A POST
// POST /api/bookmarks/:postId
// ==========================================

router.post("/:postId", protect, async (req, res) => {
    try {
        const { postId } = req.params;

        const post = await Post.findById(postId);

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Post not found."
            });
        }

        const existingBookmark = await Bookmark.findOne({
            user: req.user._id,
            post: postId
        });

        if (existingBookmark) {
            return res.status(200).json({
                success: true,
                message: "Post is already bookmarked.",
                isBookmarked: true
            });
        }

        const bookmark = await Bookmark.create({
            user: req.user._id,
            post: postId
        });

        res.status(201).json({
            success: true,
            message: "Post bookmarked successfully!",
            isBookmarked: true,
            bookmark
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(200).json({
                success: true,
                message: "Post is already bookmarked.",
                isBookmarked: true
            });
        }

        console.error("Bookmark Post Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to bookmark post."
        });
    }
});


// ==========================================
// REMOVE POST BOOKMARK
// DELETE /api/bookmarks/:postId
// ==========================================

router.delete("/:postId", protect, async (req, res) => {
    try {
        const bookmark = await Bookmark.findOneAndDelete({
            user: req.user._id,
            post: req.params.postId
        });

        if (!bookmark) {
            return res.status(404).json({
                success: false,
                message: "Bookmark not found."
            });
        }

        res.status(200).json({
            success: true,
            message: "Bookmark removed successfully!",
            isBookmarked: false
        });

    } catch (error) {
        console.error("Remove Bookmark Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to remove bookmark."
        });
    }
});


// ==========================================
// SAVE / BOOKMARK A REEL
// POST /api/bookmarks/reels/:reelId
// ==========================================

router.post("/reels/:reelId", protect, async (req, res) => {
    try {
        const { reelId } = req.params;

        const reel = await Reel.findById(reelId);

        if (!reel) {
            return res.status(404).json({
                success: false,
                message: "Reel not found."
            });
        }

        const existingBookmark = await ReelBookmark.findOne({
            user: req.user._id,
            reel: reelId
        });

        if (existingBookmark) {
            return res.status(200).json({
                success: true,
                message: "Reel is already saved.",
                isBookmarked: true
            });
        }

        const bookmark = await ReelBookmark.create({
            user: req.user._id,
            reel: reelId
        });

        res.status(201).json({
            success: true,
            message: "Reel saved successfully!",
            isBookmarked: true,
            bookmark
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(200).json({
                success: true,
                message: "Reel is already saved.",
                isBookmarked: true
            });
        }

        console.error("Bookmark Reel Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to save reel."
        });
    }
});


// ==========================================
// REMOVE REEL BOOKMARK
// DELETE /api/bookmarks/reels/:reelId
// ==========================================

router.delete("/reels/:reelId", protect, async (req, res) => {
    try {
        const bookmark = await ReelBookmark.findOneAndDelete({
            user: req.user._id,
            reel: req.params.reelId
        });

        if (!bookmark) {
            return res.status(404).json({
                success: false,
                message: "Saved reel not found."
            });
        }

        res.status(200).json({
            success: true,
            message: "Reel removed from saved items.",
            isBookmarked: false
        });

    } catch (error) {
        console.error("Remove Reel Bookmark Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to remove saved reel."
        });
    }
});


// ==========================================
// GET ALL SAVED REELS
// GET /api/bookmarks/reels
// ==========================================

router.get("/reels", protect, async (req, res) => {
    try {
        const bookmarks = await ReelBookmark.find({
            user: req.user._id
        })
            .populate({
                path: "reel",
                populate: [
                    {
                        path: "user",
                        select: "name username profilePicture"
                    },
                    {
                        path: "likes",
                        select: "name username profilePicture"
                    },
                    {
                        path: "comments.user",
                        select: "name username profilePicture"
                    }
                ]
            })
            .sort({ createdAt: -1 });

        const validBookmarks = bookmarks.filter(
            bookmark => bookmark.reel !== null
        );

        res.status(200).json({
            success: true,
            totalBookmarks: validBookmarks.length,
            bookmarks: validBookmarks
        });

    } catch (error) {
        console.error("Get Saved Reels Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch saved reels."
        });
    }
});


// ==========================================
// GET ALL SAVED POSTS
// GET /api/bookmarks
// ==========================================

router.get("/", protect, async (req, res) => {
    try {
        const bookmarks = await Bookmark.find({
            user: req.user._id
        })
            .populate({
                path: "post",
                populate: {
                    path: "user",
                    select: "name username profilePicture"
                }
            })
            .sort({ createdAt: -1 });

        const validBookmarks = bookmarks.filter(
            bookmark => bookmark.post !== null
        );

        res.status(200).json({
            success: true,
            totalBookmarks: validBookmarks.length,
            bookmarks: validBookmarks
        });

    } catch (error) {
        console.error("Get Bookmarks Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch bookmarks."
        });
    }
});


module.exports = router;
