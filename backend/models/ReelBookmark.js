
const mongoose = require("mongoose");

const reelBookmarkSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        reel: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Reel",
            required: true
        }
    },
    {
        timestamps: true
    }
);

// Prevent duplicate reel bookmarks
reelBookmarkSchema.index(
    { user: 1, reel: 1 },
    { unique: true }
);

const ReelBookmark = mongoose.model(
    "ReelBookmark",
    reelBookmarkSchema
);

module.exports = ReelBookmark;
