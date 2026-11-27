const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema(
    {
        reporter: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        reportedUser: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        reason: {
            type: String,
            required: true,
            trim: true,
            maxlength: 500
        },

        details: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: ""
        },

        context: {
            type: String,
            default: "message"
        },

        status: {
            type: String,
            enum: ["pending", "reviewed", "resolved", "rejected"],
            default: "pending"
        }
    },
    {
        timestamps: true
    }
);

reportSchema.index({
    reporter: 1,
    reportedUser: 1,
    createdAt: -1
});

module.exports = mongoose.model("Report", reportSchema);