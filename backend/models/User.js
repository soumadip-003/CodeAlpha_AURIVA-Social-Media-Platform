
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
    {
        // BASIC ACCOUNT INFORMATION
        name: {
            type: String,
            required: [true, "Name is required"],
            trim: true,
            maxlength: 50
        },

        username: {
            type: String,
            required: [true, "Username is required"],
            unique: true,
            trim: true,
            lowercase: true,
            minlength: 3,
            maxlength: 20
        },

        email: {
            type: String,
            required: [true, "Email is required"],
            unique: true,
            trim: true,
            lowercase: true
        },

        password: {
            type: String,
            required: [true, "Password is required"],
            minlength: 8,
            select: false
        },

        // PROFILE INFORMATION
        profilePicture: {
            type: String,
            default: ""
        },

        coverPicture: {
            type: String,
            default: ""
        },

        bio: {
            type: String,
            maxlength: 160,
            default: ""
        },

        // FOLLOW SYSTEM
        followers: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],

        following: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],

        // FOLLOW REQUESTS
        followRequests: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],

        // SAVED POSTS
        savedPosts: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Post"
            }
        ],

        // PINNED CHATS
        pinnedChats: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],

        // BLOCKED USERS
        blockedUsers: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],

        // PRIVACY SETTINGS
        isPrivate: {
            type: Boolean,
            default: false
        },

        activityStatus: {
            type: Boolean,
            default: true
        },

        // NOTIFICATION PREFERENCES
        notificationPreferences: {
            likes: {
                type: Boolean,
                default: true
            },

            comments: {
                type: Boolean,
                default: true
            },

            follows: {
                type: Boolean,
                default: true
            },

            messages: {
                type: Boolean,
                default: true
            }
        },

        // APPEARANCE SETTINGS
        theme: {
            type: String,
            enum: ["dark", "light"],
            default: "dark"
        },

        // ACCOUNT STATUS
        isVerified: {
            type: Boolean,
            default: false
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true
    }
);

// PASSWORD HASHING
userSchema.pre("save", async function () {
    if (!this.isModified("password")) return;

    this.password = await bcrypt.hash(this.password, 12);
});

// PASSWORD COMPARISON
userSchema.methods.comparePassword = async function (enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model("User", userSchema);

module.exports = User;
