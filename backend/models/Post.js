
const mongoose = require("mongoose");

// ==========================================
// REPLY SCHEMA
// ==========================================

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
            trim: true,
            maxlength: 500
        },

        createdAt: {
            type: Date,
            default: Date.now
        }
    }
);

// ==========================================
// COMMENT SCHEMA
// ==========================================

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
            trim: true,
            maxlength: 500
        },

        replies: {
            type: [replySchema],
            default: []
        },

        createdAt: {
            type: Date,
            default: Date.now
        }
    }
);

// ==========================================
// POST SCHEMA
// ==========================================

const postSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        caption: {
            type: String,
            trim: true,
            maxlength: 2200,
            default: ""
        },

        image: {
            type: String,
            default: ""
        },

        likes: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],

        comments: {
            type: [commentSchema],
            default: []
        }
    },
    {
        timestamps: true
    }
);

// ==========================================
// VIRTUAL: TOTAL LIKES
// ==========================================

postSchema.virtual("likesCount").get(function () {
    return this.likes.length;
});

// ==========================================
// VIRTUAL: TOTAL COMMENTS
// ==========================================

postSchema.virtual("commentsCount").get(function () {
    return this.comments.length;
});

// ==========================================
// EXPORT MODEL
// ==========================================

const Post = mongoose.model("Post", postSchema);

module.exports = Post;
