const multer = require("multer");
const path = require("path");
const fs = require("fs");

// Ensure upload directories exist
const imageUploadDir = "uploads/epapers/images";
const pdfUploadDir = "uploads/epapers/pdf";
if (!fs.existsSync(imageUploadDir)) {
  fs.mkdirSync(imageUploadDir, { recursive: true });
}
if (!fs.existsSync(pdfUploadDir)) {
  fs.mkdirSync(pdfUploadDir, { recursive: true });
}

// Configure storage for images
const imageStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const date = new Date(req.body.date || new Date());
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    const folderPath = `${imageUploadDir}/${year}/${month}/${day}`;
    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath, { recursive: true });
    }
    cb(null, folderPath);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    const filename = path.basename(file.originalname, ext);
    cb(null, `${filename}-${uniqueSuffix}${ext}`);
  },
});

// Configure storage for PDF
const pdfStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const date = new Date(req.body.date || new Date());
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    const folderPath = `${pdfUploadDir}/${year}/${month}/${day}`;
    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath, { recursive: true });
    }
    cb(null, folderPath);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    const filename = path.basename(file.originalname, ext);
    cb(null, `${filename}-${uniqueSuffix}${ext}`);
  },
});

// File filter for images
const imageFileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|gif|bmp|tiff|webp/;
  const extname = allowedTypes.test(
    path.extname(file.originalname).toLowerCase()
  );
  const mimetype = allowedTypes.test(file.mimetype);

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(
      new Error(
        "Only image files are allowed (jpeg, jpg, png, gif, bmp, tiff, webp)"
      )
    );
  }
};

// File filter for PDF
const pdfFileFilter = (req, file, cb) => {
  const allowedTypes = /pdf/;
  const extname = allowedTypes.test(
    path.extname(file.originalname).toLowerCase()
  );
  const mimetype = file.mimetype === "application/pdf";

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error("Only PDF files are allowed"));
  }
};

// Create multer instances
const uploadImages = multer({
  storage: imageStorage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max per file
    files: 50, // Max 50 files
  },
  fileFilter: imageFileFilter,
});

const uploadPDF = multer({
  storage: pdfStorage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB max for PDF
  },
  fileFilter: pdfFileFilter,
});

// Single upload for images
exports.uploadSingleImage = uploadImages.single("image");

// Multiple upload for images
exports.uploadMultipleImages = uploadImages.array("images", 50);

// Single upload for PDF
exports.uploadSinglePDF = uploadPDF.single("pdf");

// Combined middleware for handling both images and PDF
exports.uploadEpaperFiles = (req, res, next) => {
  // Use multer's fields method to handle multiple field names
  const upload = multer({
    // We need to determine storage based on field name
    storage: multer.diskStorage({
      destination: function (req, file, cb) {
        const date = new Date(req.body.date || new Date());
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        let folderPath;
        if (file.fieldname === "images" || file.fieldname === "image") {
          folderPath = `${imageUploadDir}/${year}/${month}/${day}`;
        } else if (file.fieldname === "pdf") {
          folderPath = `${pdfUploadDir}/${year}/${month}/${day}`;
        } else {
          return cb(new Error("Unexpected field: " + file.fieldname));
        }

        if (!fs.existsSync(folderPath)) {
          fs.mkdirSync(folderPath, { recursive: true });
        }
        cb(null, folderPath);
      },
      filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
        const ext = path.extname(file.originalname);
        const filename = path.basename(file.originalname, ext);
        cb(null, `${filename}-${uniqueSuffix}${ext}`);
      },
    }),
    limits: {
      fileSize: 100 * 1024 * 1024, // 100MB max (for PDF)
      files: 51, // Max 50 images + 1 PDF
    },
    fileFilter: function (req, file, cb) {
      // Check field name to apply appropriate filter
      if (file.fieldname === "images" || file.fieldname === "image") {
        const allowedTypes = /jpeg|jpg|png|gif|bmp|tiff|webp/;
        const extname = allowedTypes.test(
          path.extname(file.originalname).toLowerCase()
        );
        const mimetype = allowedTypes.test(file.mimetype);

        if (mimetype && extname) {
          return cb(null, true);
        } else {
          cb(
            new Error(
              "Only image files are allowed (jpeg, jpg, png, gif, bmp, tiff, webp)"
            )
          );
        }
      } else if (file.fieldname === "pdf") {
        const allowedTypes = /pdf/;
        const extname = allowedTypes.test(
          path.extname(file.originalname).toLowerCase()
        );
        const mimetype = file.mimetype === "application/pdf";

        if (mimetype && extname) {
          return cb(null, true);
        } else {
          cb(new Error("Only PDF files are allowed"));
        }
      } else {
        cb(new Error("Unexpected field: " + file.fieldname));
      }
    },
  });

  // Handle multiple files with different field names
  upload.fields([
    { name: "images", maxCount: 50 }, // For multiple images
    { name: "image", maxCount: 50 }, // Alternative field name (some clients might use "image")
    { name: "pdf", maxCount: 1 }, // For single PDF
  ])(req, res, function (err) {
    if (err) {
      console.error("Upload error:", err);

      // Clean up any partially uploaded files
      if (req.files) {
        Object.values(req.files).forEach((fileArray) => {
          if (Array.isArray(fileArray)) {
            fileArray.forEach((file) => {
              if (fs.existsSync(file.path)) {
                fs.unlinkSync(file.path);
              }
            });
          }
        });
      }

      return res.status(400).json({
        message: err.message || "File upload error",
      });
    }
    next();
  });
};
