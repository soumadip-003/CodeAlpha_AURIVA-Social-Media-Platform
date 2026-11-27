
const express = require("express");
const mongoose = require("mongoose");

const protect = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

const Message = require("../models/Message");
const User = require("../models/User");
const Notification = require("../models/Notification");
const Report = require("../models/Report");

const router = express.Router();

router.use(protect);

const getUserFields = "name username profilePicture";

const isValidId = id => mongoose.Types.ObjectId.isValid(id);

const getBlockedStatus = async (currentUserId, otherUserId) => {
    const [currentUser, otherUser] = await Promise.all([
        User.findById(currentUserId).select("blockedUsers"),
        User.findById(otherUserId).select("blockedUsers")
    ]);

    return {
        isBlockedByMe: (currentUser?.blockedUsers || []).some(
            id => id.toString() === otherUserId.toString()
        ),
        isBlockedByOther: (otherUser?.blockedUsers || []).some(
            id => id.toString() === currentUserId.toString()
        )
    };
};


// ==========================================
// GET ALL CONVERSATIONS
// ==========================================

router.get("/conversations", async (req, res) => {
    try {
        const currentUserId = req.user._id;

        const currentUser = await User.findById(currentUserId)
            .select("pinnedChats");

        const pinnedIds = (currentUser?.pinnedChats || [])
            .map(id => id.toString());

        const messages = await Message.find({
            $or: [
                { sender: currentUserId },
                { receiver: currentUserId }
            ],
            deletedFor: { $ne: currentUserId }
        })
            .populate("sender", getUserFields)
            .populate("receiver", getUserFields)
            .sort({ createdAt: -1 });

        const conversationMap = new Map();

        for (const message of messages) {
            if (!message.sender || !message.receiver) continue;

            const isSender =
                message.sender._id.toString() === currentUserId.toString();

            const otherUser = isSender
                ? message.receiver
                : message.sender;

            const otherUserId = otherUser._id.toString();

            if (!conversationMap.has(otherUserId)) {
                conversationMap.set(otherUserId, {
                    user: otherUser,
                    lastMessage: message,
                    unreadCount: 0,
                    isPinned: pinnedIds.includes(otherUserId)
                });
            }

            if (!isSender && !message.readAt) {
                conversationMap.get(otherUserId).unreadCount++;
            }
        }

        const conversations = Array.from(conversationMap.values());

        conversations.sort((a, b) => {
            if (a.isPinned && !b.isPinned) return -1;
            if (!a.isPinned && b.isPinned) return 1;

            return new Date(b.lastMessage.createdAt) -
                new Date(a.lastMessage.createdAt);
        });

        return res.status(200).json({
            success: true,
            conversations,
            pinnedChats: pinnedIds
        });

    } catch (error) {
        console.error("Get conversations error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to load conversations."
        });
    }
});


// ==========================================
// DELETE ONE CONVERSATION FOR CURRENT USER
// ==========================================

router.delete("/conversation/:userId", async (req, res) => {
    try {
        const currentUserId = req.user._id;
        const otherUserId = req.params.userId;

        if (
            !isValidId(otherUserId) ||
            currentUserId.toString() === otherUserId
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid conversation."
            });
        }

        const result = await Message.updateMany(
            {
                $or: [
                    { sender: currentUserId, receiver: otherUserId },
                    { sender: otherUserId, receiver: currentUserId }
                ],
                deletedFor: { $ne: currentUserId }
            },
            {
                $addToSet: { deletedFor: currentUserId },
                $pull: { pinnedBy: currentUserId }
            }
        );

        await User.findByIdAndUpdate(currentUserId, {
            $pull: { pinnedChats: otherUserId }
        });

        return res.status(200).json({
            success: true,
            message: "Conversation deleted successfully.",
            modifiedCount: result.modifiedCount
        });

    } catch (error) {
        console.error("Delete conversation error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete conversation."
        });
    }
});


// ==========================================
// DELETE MULTIPLE CONVERSATIONS
// ==========================================

router.delete("/conversations/bulk", async (req, res) => {
    try {
        const currentUserId = req.user._id;
        const userIds = req.body.userIds;

        if (!Array.isArray(userIds) || userIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please select at least one conversation."
            });
        }

        const uniqueIds = [...new Set(userIds.map(String))];

        if (
            uniqueIds.some(id => !isValidId(id)) ||
            uniqueIds.includes(currentUserId.toString())
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid user selection."
            });
        }

        const objectIds = uniqueIds.map(
            id => new mongoose.Types.ObjectId(id)
        );

        const result = await Message.updateMany(
            {
                $or: [
                    {
                        sender: currentUserId,
                        receiver: { $in: objectIds }
                    },
                    {
                        sender: { $in: objectIds },
                        receiver: currentUserId
                    }
                ],
                deletedFor: { $ne: currentUserId }
            },
            {
                $addToSet: { deletedFor: currentUserId },
                $pull: { pinnedBy: currentUserId }
            }
        );

        await User.findByIdAndUpdate(currentUserId, {
            $pull: { pinnedChats: { $in: objectIds } }
        });

        return res.status(200).json({
            success: true,
            message: "Selected conversations deleted successfully.",
            deletedConversations: uniqueIds.length,
            modifiedMessages: result.modifiedCount
        });

    } catch (error) {
        console.error("Bulk delete error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete selected conversations."
        });
    }
});


// ==========================================
// PIN CHAT (MAXIMUM 3)
// ==========================================

router.post("/pin/:userId", async (req, res) => {
    try {
        const currentUserId = req.user._id;
        const otherUserId = req.params.userId;

        if (
            !isValidId(otherUserId) ||
            currentUserId.toString() === otherUserId
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        const otherUser = await User.findById(otherUserId);

        if (!otherUser) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const currentUser = await User.findById(currentUserId)
            .select("pinnedChats");

        const pinnedIds = (currentUser?.pinnedChats || [])
            .map(id => id.toString());

        if (pinnedIds.includes(otherUserId)) {
            return res.status(200).json({
                success: true,
                message: "Chat is already pinned.",
                pinnedChats: pinnedIds
            });
        }

        if (pinnedIds.length >= 3) {
            return res.status(400).json({
                success: false,
                code: "PIN_LIMIT_REACHED",
                message: "You can pin only 3 chats. Unpin one first.",
                pinnedChats: pinnedIds
            });
        }

        await User.findByIdAndUpdate(currentUserId, {
            $addToSet: { pinnedChats: otherUserId }
        });

        return res.status(200).json({
            success: true,
            message: "Chat pinned successfully.",
            pinnedChats: [...pinnedIds, otherUserId]
        });

    } catch (error) {
        console.error("Pin chat error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to pin chat."
        });
    }
});


// ==========================================
// UNPIN CHAT
// ==========================================

router.delete("/pin/:userId", async (req, res) => {
    try {
        const otherUserId = req.params.userId;

        if (!isValidId(otherUserId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        await User.findByIdAndUpdate(req.user._id, {
            $pull: { pinnedChats: otherUserId }
        });

        const user = await User.findById(req.user._id)
            .select("pinnedChats");

        return res.status(200).json({
            success: true,
            message: "Chat unpinned successfully.",
            pinnedChats: (user?.pinnedChats || []).map(String)
        });

    } catch (error) {
        console.error("Unpin chat error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to unpin chat."
        });
    }
});


// ==========================================
// BLOCK USER
// ==========================================

router.post("/block/:userId", async (req, res) => {
    try {
        const currentUserId = req.user._id;
        const otherUserId = req.params.userId;

        if (
            !isValidId(otherUserId) ||
            currentUserId.toString() === otherUserId
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        const otherUser = await User.findById(otherUserId);

        if (!otherUser) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        await User.findByIdAndUpdate(currentUserId, {
            $addToSet: { blockedUsers: otherUserId },
            $pull: { pinnedChats: otherUserId }
        });

        return res.status(200).json({
            success: true,
            message: "User blocked successfully."
        });

    } catch (error) {
        console.error("Block user error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to block user."
        });
    }
});


// ==========================================
// UNBLOCK USER
// ==========================================

router.delete("/block/:userId", async (req, res) => {
    try {
        const otherUserId = req.params.userId;

        if (!isValidId(otherUserId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        await User.findByIdAndUpdate(req.user._id, {
            $pull: { blockedUsers: otherUserId }
        });

        return res.status(200).json({
            success: true,
            message: "User unblocked successfully."
        });

    } catch (error) {
        console.error("Unblock user error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to unblock user."
        });
    }
});


// ==========================================
// REPORT USER
// ==========================================

router.post("/report/:userId", async (req, res) => {
    try {
        const currentUserId = req.user._id;
        const otherUserId = req.params.userId;

        const reason = (req.body.reason || "").trim();
        const details = (req.body.details || "").trim();

        if (
            !isValidId(otherUserId) ||
            currentUserId.toString() === otherUserId
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        if (!reason) {
            return res.status(400).json({
                success: false,
                message: "Please provide a report reason."
            });
        }

        const otherUser = await User.findById(otherUserId);

        if (!otherUser) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const report = await Report.create({
            reporter: currentUserId,
            reportedUser: otherUserId,
            reason,
            details,
            context: "message"
        });

        return res.status(201).json({
            success: true,
            message: "Report submitted successfully.",
            reportId: report._id
        });

    } catch (error) {
        console.error("Report user error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to submit report."
        });
    }
});


// ==========================================
// PIN INDIVIDUAL MESSAGE
// MAXIMUM 3 PER CONVERSATION PER USER
// ==========================================

router.post("/message/:messageId/pin", async (req, res) => {
    try {
        const { messageId } = req.params;
        const currentUserId = req.user._id;

        if (!isValidId(messageId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid message ID."
            });
        }

        const message = await Message.findOne({
            _id: messageId,
            $or: [
                { sender: currentUserId },
                { receiver: currentUserId }
            ],
            deletedFor: { $ne: currentUserId }
        });

        if (!message) {
            return res.status(404).json({
                success: false,
                message: "Message not found."
            });
        }

        const alreadyPinned = (message.pinnedBy || []).some(
            id => id.toString() === currentUserId.toString()
        );

        if (alreadyPinned) {
            return res.status(200).json({
                success: true,
                message: "Message is already pinned."
            });
        }

        const otherUserId =
            message.sender.toString() === currentUserId.toString()
                ? message.receiver
                : message.sender;

        const conversationFilter = {
            $or: [
                {
                    sender: currentUserId,
                    receiver: otherUserId
                },
                {
                    sender: otherUserId,
                    receiver: currentUserId
                }
            ],
            pinnedBy: currentUserId,
            deletedFor: { $ne: currentUserId }
        };

        const pinnedCount = await Message.countDocuments(
            conversationFilter
        );

        if (pinnedCount >= 3) {
            return res.status(400).json({
                success: false,
                code: "MESSAGE_PIN_LIMIT_REACHED",
                message: "You can pin maximum 3 messages in this conversation.",
                pinnedCount
            });
        }

        await Message.updateOne(
            {
                _id: messageId,
                pinnedBy: { $ne: currentUserId }
            },
            {
                $addToSet: { pinnedBy: currentUserId }
            }
        );

        return res.status(200).json({
            success: true,
            message: "Message pinned successfully.",
            pinnedCount: pinnedCount + 1
        });

    } catch (error) {
        console.error("Pin message error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to pin message."
        });
    }
});


// ==========================================
// UNPIN INDIVIDUAL MESSAGE
// ==========================================

router.delete("/message/:messageId/pin", async (req, res) => {
    try {
        const { messageId } = req.params;
        const currentUserId = req.user._id;

        if (!isValidId(messageId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid message ID."
            });
        }

        const message = await Message.findOne({
            _id: messageId,
            $or: [
                { sender: currentUserId },
                { receiver: currentUserId }
            ],
            deletedFor: { $ne: currentUserId }
        });

        if (!message) {
            return res.status(404).json({
                success: false,
                message: "Message not found."
            });
        }

        await Message.updateOne(
            { _id: messageId },
            { $pull: { pinnedBy: currentUserId } }
        );

        const otherUserId =
            message.sender.toString() === currentUserId.toString()
                ? message.receiver
                : message.sender;

        const pinnedCount = await Message.countDocuments({
            $or: [
                {
                    sender: currentUserId,
                    receiver: otherUserId
                },
                {
                    sender: otherUserId,
                    receiver: currentUserId
                }
            ],
            pinnedBy: currentUserId,
            deletedFor: { $ne: currentUserId }
        });

        return res.status(200).json({
            success: true,
            message: "Message unpinned successfully.",
            pinnedCount
        });

    } catch (error) {
        console.error("Unpin message error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to unpin message."
        });
    }
});


// ==========================================
// DELETE MESSAGE FOR ME
// ==========================================

router.delete("/message/:messageId/me", async (req, res) => {
    try {
        const { messageId } = req.params;
        const currentUserId = req.user._id;

        if (!isValidId(messageId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid message ID."
            });
        }

        const result = await Message.updateOne(
            {
                _id: messageId,
                $or: [
                    { sender: currentUserId },
                    { receiver: currentUserId }
                ],
                deletedFor: { $ne: currentUserId }
            },
            {
                $addToSet: { deletedFor: currentUserId },
                $pull: { pinnedBy: currentUserId }
            }
        );

        if (!result.matchedCount) {
            return res.status(404).json({
                success: false,
                message: "Message not found or already deleted."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Message deleted for you."
        });

    } catch (error) {
        console.error("Delete message for me error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete message."
        });
    }
});


// ==========================================
// DELETE MESSAGE FOR EVERYONE
// ONLY ORIGINAL SENDER CAN DELETE
// ==========================================

router.delete("/message/:messageId/everyone", async (req, res) => {
    try {
        const { messageId } = req.params;
        const currentUserId = req.user._id;

        if (!isValidId(messageId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid message ID."
            });
        }

        const result = await Message.deleteOne({
            _id: messageId,
            sender: currentUserId
        });

        if (!result.deletedCount) {
            return res.status(404).json({
                success: false,
                message: "Message not found or you are not allowed to delete it for everyone."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Message deleted for everyone."
        });

    } catch (error) {
        console.error("Delete message for everyone error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete message for everyone."
        });
    }
});


// ==========================================
// FORWARD MESSAGE
// ==========================================

router.post("/forward/:messageId", async (req, res) => {
    try {
        const { messageId } = req.params;
        const senderId = req.user._id;
        const receiverId = req.body.receiverId;

        if (!isValidId(messageId) || !isValidId(receiverId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid message or receiver ID."
            });
        }

        if (senderId.toString() === receiverId) {
            return res.status(400).json({
                success: false,
                message: "You cannot forward a message to yourself."
            });
        }

        const originalMessage = await Message.findOne({
            _id: messageId,
            $or: [
                { sender: senderId },
                { receiver: senderId }
            ],
            deletedFor: { $ne: senderId }
        });

        if (!originalMessage) {
            return res.status(404).json({
                success: false,
                message: "Original message not found."
            });
        }

        const receiver = await User.findById(receiverId)
            .select("blockedUsers");

        const sender = await User.findById(senderId)
            .select("blockedUsers");

        if (!receiver) {
            return res.status(404).json({
                success: false,
                message: "Receiver not found."
            });
        }

        const senderBlockedReceiver = (sender?.blockedUsers || [])
            .some(id => id.toString() === receiverId);

        const receiverBlockedSender = (receiver.blockedUsers || [])
            .some(id => id.toString() === senderId.toString());

        if (senderBlockedReceiver || receiverBlockedSender) {
            return res.status(403).json({
                success: false,
                code: "USER_BLOCKED",
                message: "You cannot forward messages to this user."
            });
        }

        const forwardedMessage = await Message.create({
            sender: senderId,
            receiver: receiverId,
            text: originalMessage.text,
            imageUrl: originalMessage.imageUrl
        });

        try {
            await Notification.create({
                sender: senderId,
                recipient: receiverId,
                type: "message",
                message: "Forwarded you a message",
                post: null,
                isRead: false
            });
        } catch (notificationError) {
            console.error("Forward notification error:", notificationError);
        }

        return res.status(201).json({
            success: true,
            message: "Message forwarded successfully.",
            data: forwardedMessage
        });

    } catch (error) {
        console.error("Forward message error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to forward message."
        });
    }
});


// ==========================================
// GET MESSAGES WITH A PARTICULAR USER
// ALSO RETURNS PINNED MESSAGES AND REPLY DATA
// ==========================================

router.get("/:userId", async (req, res) => {
    try {
        const currentUserId = req.user._id;
        const otherUserId = req.params.userId;

        if (!isValidId(otherUserId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        if (currentUserId.toString() === otherUserId) {
            return res.status(400).json({
                success: false,
                message: "Invalid conversation."
            });
        }

        const otherUser = await User.findById(otherUserId)
            .select(getUserFields);

        if (!otherUser) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const blockStatus = await getBlockedStatus(
            currentUserId,
            otherUserId
        );

        await Message.updateMany(
            {
                sender: otherUserId,
                receiver: currentUserId,
                readAt: null,
                deletedFor: { $ne: currentUserId }
            },
            {
                $set: { readAt: new Date() }
            }
        );

        await Notification.updateMany(
            {
                sender: otherUserId,
                recipient: currentUserId,
                type: "message",
                isRead: false
            },
            {
                $set: { isRead: true }
            }
        );

        const foundMessages = await Message.find({
            $or: [
                { sender: currentUserId, receiver: otherUserId },
                { sender: otherUserId, receiver: currentUserId }
            ],
            deletedFor: { $ne: currentUserId }
        })
            .populate("sender", getUserFields)
            .populate("receiver", getUserFields)
            .populate({
                path: "replyTo",
                populate: {
                    path: "sender",
                    select: getUserFields
                }
            })
            .sort({ createdAt: 1 });

        const messages = foundMessages.map(message => {
            const item = message.toObject();

            item.isPinned = (message.pinnedBy || []).some(
                id => id.toString() === currentUserId.toString()
            );

            return item;
        });

        const pinnedMessages = messages
            .filter(message => message.isPinned)
            .sort((a, b) => {
                return new Date(a.createdAt) - new Date(b.createdAt);
            })
            .map(message => ({
                _id: message._id,
                text: message.text,
                imageUrl: message.imageUrl,
                sender: message.sender,
                createdAt: message.createdAt
            }));

        return res.status(200).json({
            success: true,
            user: otherUser,
            messages,
            pinnedMessages,
            pinnedMessageCount: pinnedMessages.length,
            isBlockedByMe: blockStatus.isBlockedByMe,
            isBlockedByOther: blockStatus.isBlockedByOther
        });

    } catch (error) {
        console.error("Get messages error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to load messages."
        });
    }
});


// ==========================================
// SEND MESSAGE (TEXT / IMAGE / REPLY)
// ==========================================

router.post("/:receiverId", upload.single("image"), async (req, res) => {
    try {
        const senderId = req.user._id;
        const receiverId = req.params.receiverId;
        const text = (req.body.text || "").trim();

        const replyTo = req.body.replyTo || null;

        if (!isValidId(receiverId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid receiver ID."
            });
        }

        if (senderId.toString() === receiverId) {
            return res.status(400).json({
                success: false,
                message: "You cannot send a message to yourself."
            });
        }

        if (!text && !req.file) {
            return res.status(400).json({
                success: false,
                message: "Please enter a message or select an image."
            });
        }

        const receiver = await User.findById(receiverId)
            .select("blockedUsers");

        if (!receiver) {
            return res.status(404).json({
                success: false,
                message: "Receiver not found."
            });
        }

        const sender = await User.findById(senderId)
            .select("blockedUsers");

        const senderBlockedReceiver = (sender?.blockedUsers || [])
            .some(id => id.toString() === receiverId);

        const receiverBlockedSender = (receiver.blockedUsers || [])
            .some(id => id.toString() === senderId.toString());

        if (senderBlockedReceiver || receiverBlockedSender) {
            return res.status(403).json({
                success: false,
                code: "USER_BLOCKED",
                message: "You cannot send messages to this user."
            });
        }

        // Validate reply reference belongs to this conversation
        if (replyTo) {
            if (!isValidId(replyTo)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid reply message ID."
                });
            }

            const originalMessage = await Message.findOne({
                _id: replyTo,
                $or: [
                    { sender: senderId, receiver: receiverId },
                    { sender: receiverId, receiver: senderId }
                ],
                deletedFor: { $ne: senderId }
            });

            if (!originalMessage) {
                return res.status(404).json({
                    success: false,
                    message: "The message you are replying to was not found."
                });
            }
        }

        const imageUrl = req.file
            ? `/uploads/${req.file.filename}`
            : "";

        const newMessage = await Message.create({
            sender: senderId,
            receiver: receiverId,
            text,
            imageUrl,
            replyTo: replyTo || null
        });

        const populatedMessage = await Message.findById(newMessage._id)
            .populate("sender", getUserFields)
            .populate("receiver", getUserFields)
            .populate({
                path: "replyTo",
                populate: {
                    path: "sender",
                    select: getUserFields
                }
            });

        try {
            await Notification.create({
                sender: senderId,
                recipient: receiverId,
                type: "message",
                message: text
                    ? text.slice(0, 120)
                    : "Sent you a photo",
                post: null,
                isRead: false
            });
        } catch (notificationError) {
            console.error("Message notification error:", notificationError);
        }

        return res.status(201).json({
            success: true,
            message: "Message sent successfully.",
            data: populatedMessage
        });

    } catch (error) {
        console.error("Send message error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to send message."
        });
    }
});


// ==========================================
// MARK CONVERSATION AS READ
// ==========================================

router.patch("/:userId/read", async (req, res) => {
    try {
        const currentUserId = req.user._id;
        const otherUserId = req.params.userId;

        if (!isValidId(otherUserId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        const result = await Message.updateMany(
            {
                sender: otherUserId,
                receiver: currentUserId,
                readAt: null,
                deletedFor: { $ne: currentUserId }
            },
            {
                $set: { readAt: new Date() }
            }
        );

        await Notification.updateMany(
            {
                sender: otherUserId,
                recipient: currentUserId,
                type: "message",
                isRead: false
            },
            {
                $set: { isRead: true }
            }
        );

        return res.status(200).json({
            success: true,
            message: "Conversation marked as read.",
            modifiedCount: result.modifiedCount
        });

    } catch (error) {
        console.error("Mark messages as read error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to mark conversation as read."
        });
    }
});

module.exports = router;
