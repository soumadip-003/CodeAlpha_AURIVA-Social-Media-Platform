
const express = require("express");
const mongoose = require("mongoose");
const protect = require("../middleware/authMiddleware");
const Notification = require("../models/Notification");

const router = express.Router();

// ==========================================
// GET ALL NOTIFICATIONS
// GET /api/notifications
// ==========================================

router.get("/", protect, async (req, res) => {
    try {
        const notifications = await Notification.find({
            recipient: req.user._id
        })
            .populate("sender", "name username profilePicture")
            .populate("post", "caption image")
            .sort({ createdAt: -1 })
            .limit(50);

        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false
        });

        res.status(200).json({
            success: true,
            totalNotifications: notifications.length,
            unreadCount,
            notifications
        });

    } catch (error) {
        console.error("Get Notifications Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to fetch notifications."
        });
    }
});

// ==========================================
// MARK SINGLE NOTIFICATION AS READ
// PUT /api/notifications/:id/read
// ==========================================

router.put("/:id/read", protect, async (req, res) => {
    try {
        const notificationId = req.params.id;

        if (!mongoose.Types.ObjectId.isValid(notificationId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid notification ID."
            });
        }

        const notification = await Notification.findOne({
            _id: notificationId,
            recipient: req.user._id
        });

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: "Notification not found."
            });
        }

        notification.isRead = true;
        await notification.save();

        res.status(200).json({
            success: true,
            message: "Notification marked as read.",
            notification
        });

    } catch (error) {
        console.error("Read Notification Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to update notification."
        });
    }
});

// ==========================================
// MARK ALL NOTIFICATIONS AS READ
// PUT /api/notifications/read-all
// ==========================================

router.put("/read-all", protect, async (req, res) => {
    try {
        const result = await Notification.updateMany(
            {
                recipient: req.user._id,
                isRead: false
            },
            {
                $set: { isRead: true }
            }
        );

        res.status(200).json({
            success: true,
            message: "All notifications marked as read.",
            modifiedCount: result.modifiedCount
        });

    } catch (error) {
        console.error("Read All Notifications Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to update notifications."
        });
    }
});

// ==========================================
// DELETE SINGLE NOTIFICATION
// DELETE /api/notifications/:id
// ==========================================

router.delete("/:id", protect, async (req, res) => {
    try {
        const notificationId = req.params.id;

        if (!mongoose.Types.ObjectId.isValid(notificationId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid notification ID."
            });
        }

        const notification = await Notification.findOneAndDelete({
            _id: notificationId,
            recipient: req.user._id
        });

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: "Notification not found."
            });
        }

        res.status(200).json({
            success: true,
            message: "Notification deleted successfully."
        });

    } catch (error) {
        console.error("Delete Notification Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Failed to delete notification."
        });
    }
});

module.exports = router;
