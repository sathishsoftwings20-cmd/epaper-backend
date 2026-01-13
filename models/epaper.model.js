const mongoose = require("mongoose");

const epaperSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, "Newspaper name is required"],
    trim: true,
  },
  date: {
    type: Date,
    required: [true, "Publication date is required"],
    index: true,
  },
  // Multiple images (pages)
  images: [
    {
      pageNumber: Number,
      imageUrl: String,
      originalName: String,
      mimeType: String,
      size: Number,
      uploadedAt: { type: Date, default: Date.now },
    },
  ],
  // Single PDF file
  pdf: {
    fileUrl: String,
    originalName: String,
    mimeType: String,
    size: Number,
    uploadedAt: { type: Date, default: Date.now },
  },
  totalPages: {
    type: Number,
    default: 0,
  },
  status: {
    type: String,
    enum: ["draft", "published", "archived"],
    default: "draft",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
});

// Update timestamp on save
epaperSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model("Epaper", epaperSchema);
