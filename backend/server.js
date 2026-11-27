
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const path = require("path");
const fs = require("fs");
require("dotenv").config();

// ==========================================
// IMPORT ROUTES
// ==========================================

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const postRoutes = require("./routes/postRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const bookmarkRoutes = require("./routes/bookmarkRoutes");
const reelRoutes = require("./routes/reelRoutes");
const messageRoutes = require("./routes/messageRoutes");
const reportRoutes = require("./routes/reportRoutes");

const app = express();

// ==========================================
// PROJECT PATHS
// ==========================================

const projectPath = path.resolve(__dirname, "..");

const frontendFolder = path.join(projectPath, "frontend");
const rootCreatePost = path.join(projectPath, "create-post.html");
const frontendCreatePost = path.join(frontendFolder, "create-post.html");

// Choose the actual frontend directory
let frontendPath = projectPath;

if (fs.existsSync(frontendCreatePost)) {
    frontendPath = frontendFolder;
} else if (fs.existsSync(rootCreatePost)) {
    frontendPath = projectPath;
}

// ==========================================
// MIDDLEWARE
// ==========================================

app.use(cors());

app.use(express.json());

app.use(express.urlencoded({
    extended: true
}));

// ==========================================
// STATIC FILES - FRONTEND
// ==========================================

app.use(express.static(frontendPath));

// ==========================================
// STATIC FILES - UPLOADED IMAGES
// ==========================================

app.use(
    "/uploads",
    express.static(path.join(__dirname, "uploads"))
);

// ==========================================
// CREATE POST PAGE
// ==========================================

app.get("/create-post.html", (req, res) => {
    const createPostFile = path.join(
        frontendPath,
        "create-post.html"
    );

    if (!fs.existsSync(createPostFile)) {
        return res.status(404).send(`
            <h2>Create Post page not found!</h2>
            <p>Expected file location:</p>
            <p>${createPostFile}</p>
            <p>Please check your frontend folder.</p>
        `);
    }

    res.sendFile(createPostFile);
});

// ==========================================
// HOME ROUTE
// ==========================================

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Welcome to AURIVA API 🚀",
        status: "Server is running"
    });
});

// ==========================================
// API ROUTES
// ==========================================

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/bookmarks", bookmarkRoutes);
app.use("/api/reels", reelRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/reports", reportRoutes);

// ==========================================
// ERROR HANDLER
// ==========================================

app.use((err, req, res, next) => {
    console.error("Server Error:", err);

    res.status(err.status || 500).json({
        success: false,
        message: err.message || "Internal Server Error"
    });
});

// ==========================================
// MONGODB CONNECTION
// ==========================================

mongoose
    .connect(process.env.MONGODB_URI)
    .then(() => {
        console.log("MongoDB Connected Successfully! ✅");

        const PORT = process.env.PORT || 5000;

        app.listen(PORT, () => {
            console.log("==================================");
            console.log("AURIVA Server Started 🚀");
            console.log(`Server: http://localhost:${PORT}`);
            console.log(`Frontend: ${frontendPath}`);
            console.log(
                "Create Post exists:",
                fs.existsSync(
                    path.join(frontendPath, "create-post.html")
                )
            );
            console.log("Report API: /api/reports");
            console.log("==================================");
        });
    })
    .catch((error) => {
        console.error(
            "MongoDB Connection Failed:",
            error.message
        );

        process.exit(1);
    });
