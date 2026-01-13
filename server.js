const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const connectDB = require("./config/db");
const path = require("path");
dotenv.config();

connectDB();

const app = express();

// CORS configuration
const allowedOrigins = [
  process.env.FRONTEND_URL, // https://epaper-frontend-hgcd.vercel.app
  "http://localhost:5173",
  "http://localhost:3000",
];

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (like mobile apps, curl, etc)
      if (!origin) return callback(null, true);

      // Check if the origin is in the allowed list
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Also check without trailing slash if needed
      const normalizedOrigin = origin.endsWith("/")
        ? origin.slice(0, -1)
        : origin;

      if (
        allowedOrigins.some((allowed) => {
          const normalizedAllowed = allowed.endsWith("/")
            ? allowed.slice(0, -1)
            : allowed;
          return normalizedAllowed === normalizedOrigin;
        })
      ) {
        return callback(null, true);
      }

      // If origin is not allowed
      console.error(`CORS blocked for origin: ${origin}`);
      return callback(new Error("Not allowed by CORS"), false);
    },
    credentials: true,
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files statically
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Routes
app.use("/api/auth", require("./routes/auth.routes"));
app.use("/api/users", require("./routes/user.routes"));
app.use("/api/epapers", require("./routes/epaper.routes"));

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);

  // Multer errors
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({
      message: "File size too large. Maximum size is 10MB.",
    });
  }

  if (err.code === "LIMIT_FILE_COUNT") {
    return res.status(400).json({
      message: "Too many files. Maximum is 50 files.",
    });
  }

  if (err.message.includes("image files")) {
    return res.status(400).json({
      message: err.message,
    });
  }

  // CORS errors
  if (err.message === "Not allowed by CORS") {
    return res.status(403).json({
      message: "CORS policy: Origin not allowed",
    });
  }

  res.status(500).json({
    message: "Something went wrong!",
    error: process.env.NODE_ENV === "development" ? err.message : undefined,
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
