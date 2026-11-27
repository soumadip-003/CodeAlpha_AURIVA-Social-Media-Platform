
const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
    {
        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        receiver: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        text: {
            type: String,
            trim: true,
            maxlength: 5000,
            default: ""
        },

        imageUrl: {
            type: String,
            default: ""
        },

        readAt: {
            type: Date,
            default: null
        },

        // ==========================================
        // REPLY TO ORIGINAL MESSAGE
        // ==========================================

        replyTo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Message",
            default: null
        },

        // ==========================================
        // PINNED BY USERS
        // Maximum 3 per conversation per user
        // Limit will be enforced in messageRoutes.js
        // ==========================================

        pinnedBy: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],

        // ==========================================
        // DELETE FOR ME / CONVERSATION DELETE
        // ==========================================

        deletedFor: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ]
    },
    {
        timestamps: true
    }
);


// ==========================================
// INDEXES
// ==========================================

messageSchema.index({
    sender: 1,
    receiver: 1,
    createdAt: -1
});

messageSchema.index({
    receiver: 1,
    readAt: 1
});

messageSchema.index({
    deletedFor: 1,
    createdAt: -1
});

messageSchema.index({
    pinnedBy: 1
});

messageSchema.index({
    replyTo: 1
});


// ==========================================
// MESSAGE MODEL
// ==========================================

module.exports = mongoose.model("Message", messageSchema);
