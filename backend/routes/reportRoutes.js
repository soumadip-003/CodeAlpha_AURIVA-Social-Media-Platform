
const express = require("express");
const mongoose = require("mongoose");

const protect = require("../middleware/authMiddleware");
const Report = require("../models/Report");
const User = require("../models/User");

const router = express.Router();

const allowedReasons = [
    "Spam",
    "Fake Account",
    "Harassment or Bullying",
    "Hate Speech",
    "Inappropriate Content",
    "Violence",
    "Scam or Fraud",
    "Other"
];

// ==========================================
// POST /api/reports
// Submit a Report
// ==========================================

router.post("/", protect, async (req, res) => {
    try {
        const { reportedUser, reason, details, context } = req.body;

        // Validate reported user ID
        if (!mongoose.Types.ObjectId.isValid(reportedUser)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        // Prevent self-report
        if (String(req.user._id) === String(reportedUser)) {
            return res.status(400).json({
                success: false,
                message: "You cannot report yourself."
            });
        }

        // Validate reason
        if (
            typeof reason !== "string" ||
            !allowedReasons.includes(reason)
        ) {
            return res.status(400).json({
                success: false,
                message: "Please select a valid report reason."
            });
        }

        // Validate details
        if (
            details !== undefined &&
            (typeof details !== "string" || details.length > 2000)
        ) {
            return res.status(400).json({
                success: false,
                message: "Details cannot exceed 2000 characters."
            });
        }

        // Validate target user
        const targetUser = await User.findById(reportedUser);

        if (!targetUser || !targetUser.isActive) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        // Create report
        const report = await Report.create({
            reporter: req.user._id,
            reportedUser: targetUser._id,
            reason,
            details: (details || "").trim(),
            context: ["post", "reel", "profile"].includes(context)
                ? context
                : "post"
        });

        return res.status(201).json({
            success: true,
            message: "Report submitted successfully. Thank you for helping keep AURIVA safe.",
            report: {
                id: report._id,
                reason: report.reason,
                status: report.status,
                createdAt: report.createdAt
            }
        });

    } catch (error) {
        console.error("Submit Report Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to submit report."
        });
    }
});


// ==========================================
// GET /api/reports/my-reports
// Fetch Logged-in User's Submitted Reports
// PRIVATE
// ==========================================

router.get("/my-reports", protect, async (req, res) => {
    try {
        const reports = await Report.find({
            reporter: req.user._id
        })
            .populate("reportedUser", "name username profilePicture")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            totalReports: reports.length,
            reports
        });

    } catch (error) {
        console.error("Fetch Reports Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch reports."
        });
    }
});

module.exports = router;
