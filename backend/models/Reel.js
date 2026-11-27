
const mongoose = require("mongoose");

const replySchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        text: {
            type: String,
            required: true,
            trim: true
        }
    },
    { timestamps: true }
);

const commentSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        text: {
            type: String,
            required: true,
            trim: true
        },
        replies: [replySchema]
    },
    { timestamps: true }
);

const reelSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        video: {
            type: String,
            required: true
        },

        caption: {
            type: String,
            trim: true,
            maxlength: 2200,
            default: ""
        },

        hashtags: [{
            type: String,
            trim: true
        }],

        likes: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        }],

        comments: [commentSchema],

        views: {
            type: Number,
            default: 0
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Reel", reelSchema);
