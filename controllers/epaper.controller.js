const Epaper = require("../models/epaper.model");
const fs = require("fs");
const path = require("path");

// Helper: Format date to folder path
const getImageDateFolderPath = (date) => {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `uploads/epapers/images/${year}/${month}/${day}`;
};

const getPdfDateFolderPath = (date) => {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `uploads/epapers/pdf/${year}/${month}/${day}`;
};

// Clean up uploaded files on error
const cleanupUploadedFiles = (req) => {
  if (!req.files) return;

  // Clean up all files from req.files object
  Object.values(req.files).forEach((fileArray) => {
    if (Array.isArray(fileArray)) {
      fileArray.forEach((file) => {
        if (file.path && fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      });
    }
  });
};

// Helper: Check if ePaper exists for a specific date
const checkEpaperExistsForDate = async (date, excludeId = null) => {
  // Create start and end of the day
  const startDate = new Date(date);
  startDate.setHours(0, 0, 0, 0);

  const endDate = new Date(date);
  endDate.setHours(23, 59, 59, 999);

  // Build query
  const query = {
    date: { $gte: startDate, $lte: endDate },
  };

  // Exclude current ePaper when updating
  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  // Check if ePaper exists
  const existingEpaper = await Epaper.findOne(query);

  return existingEpaper;
};

// Create new ePaper with BOTH images AND PDF
exports.createEpaper = async (req, res) => {
  try {
    const { name, date } = req.body;
    const userId = req.user?.id;

    if (!name || !date) {
      return res.status(400).json({
        message: "Name and date are required",
      });
    }

    // Check if ePaper already exists for this date
    const existingEpaper = await checkEpaperExistsForDate(date);
    if (existingEpaper) {
      return res.status(400).json({
        message: `An ePaper already exists for ${new Date(
          date
        ).toLocaleDateString()}. Please use a different date or update the existing one.`,
      });
    }

    // Get images and PDF from req.files object
    const imageFiles = req.files?.["images"] || req.files?.["image"] || [];
    const pdfFiles = req.files?.["pdf"] || [];

    // Check if at least one file is uploaded (images or PDF)
    if (imageFiles.length === 0 && pdfFiles.length === 0) {
      return res.status(400).json({
        message: "At least one image or a PDF is required",
      });
    }

    const epaperData = {
      name,
      date: new Date(date),
      createdBy: userId,
      updatedBy: userId,
    };

    // Handle images upload (can be multiple)
    if (imageFiles.length > 0) {
      const images = imageFiles.map((file, index) => ({
        pageNumber: index + 1,
        imageUrl: file.path.replace(/\\/g, "/"),
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
      }));

      epaperData.images = images;
      epaperData.totalPages = images.length;
    }

    // Handle PDF upload (single file) - take first if multiple
    if (pdfFiles.length > 0) {
      const pdfFile = pdfFiles[0]; // Take first PDF
      epaperData.pdf = {
        fileUrl: pdfFile.path.replace(/\\/g, "/"),
        originalName: pdfFile.originalname,
        mimeType: pdfFile.mimetype,
        size: pdfFile.size,
      };

      // If no images, set totalPages to 1 for PDF
      if (!epaperData.images || epaperData.images.length === 0) {
        epaperData.totalPages = 1;
      }
    }

    const epaper = new Epaper(epaperData);
    await epaper.save();

    res.status(201).json({
      message: "ePaper created successfully",
      epaper: {
        _id: epaper._id,
        name: epaper.name,
        date: epaper.date,
        totalPages: epaper.totalPages,
        images: epaper.images || [],
        pdf: epaper.pdf || null,
      },
    });
  } catch (error) {
    console.error("Create ePaper error:", error);

    // Clean up uploaded files
    cleanupUploadedFiles(req);

    if (error.name === "ValidationError") {
      return res.status(400).json({
        message: Object.values(error.errors)
          .map((err) => err.message)
          .join(", "),
      });
    }

    res.status(500).json({
      message: "Server error creating ePaper",
    });
  }
};

// Update ePaper with BOTH images AND PDF
exports.updateEpaper = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, date, status, removePDF, replaceImageId } = req.body;
    const userId = req.user?.id;

    const epaper = await Epaper.findById(id);
    if (!epaper) {
      return res.status(404).json({
        message: "ePaper not found",
      });
    }

    // Check if updating date and if ePaper already exists for new date
    if (date) {
      const newDate = new Date(date);
      const existingEpaper = await checkEpaperExistsForDate(newDate, id);
      if (existingEpaper) {
        return res.status(400).json({
          message: `An ePaper already exists for ${newDate.toLocaleDateString()}. Please use a different date.`,
        });
      }
      epaper.date = newDate;
    }

    // Update basic fields
    if (name) epaper.name = name;
    if (status) epaper.status = status;

    // Get files from req.files object
    const imageFiles = req.files?.["images"] || req.files?.["image"] || [];
    const pdfFiles = req.files?.["pdf"] || [];

    // Handle PDF operations
    if (pdfFiles.length > 0) {
      // Delete old PDF if exists
      if (epaper.pdf && epaper.pdf.fileUrl) {
        if (fs.existsSync(epaper.pdf.fileUrl)) {
          fs.unlinkSync(epaper.pdf.fileUrl);
        }
      }

      // Set new PDF
      const pdfFile = pdfFiles[0];
      epaper.pdf = {
        fileUrl: pdfFile.path.replace(/\\/g, "/"),
        originalName: pdfFile.originalname,
        mimeType: pdfFile.mimetype,
        size: pdfFile.size,
        uploadedAt: new Date(),
      };
    } else if (removePDF === "true" && epaper.pdf) {
      // Remove PDF if requested
      if (epaper.pdf.fileUrl && fs.existsSync(epaper.pdf.fileUrl)) {
        fs.unlinkSync(epaper.pdf.fileUrl);
      }
      epaper.pdf = null;
    }

    // Handle image operations
    if (imageFiles.length > 0) {
      // Handle image replacement
      if (replaceImageId) {
        const imageIndex = epaper.images.findIndex(
          (img) => img._id.toString() === replaceImageId
        );

        if (imageIndex !== -1) {
          // Delete old image file
          const oldImage = epaper.images[imageIndex];
          if (oldImage.imageUrl && fs.existsSync(oldImage.imageUrl)) {
            fs.unlinkSync(oldImage.imageUrl);
          }

          // Replace with new image
          const newFile = imageFiles[0];
          epaper.images[imageIndex] = {
            _id: oldImage._id,
            pageNumber: oldImage.pageNumber,
            imageUrl: newFile.path.replace(/\\/g, "/"),
            originalName: newFile.originalname,
            mimeType: newFile.mimetype,
            size: newFile.size,
            uploadedAt: new Date(),
          };

          // Remove the file from imageFiles so it's not added again
          imageFiles.shift();
        }
      }

      // Add new images if any remaining
      if (imageFiles.length > 0) {
        const newImages = imageFiles.map((file, index) => ({
          pageNumber: epaper.images.length + index + 1,
          imageUrl: file.path.replace(/\\/g, "/"),
          originalName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
          uploadedAt: new Date(),
        }));

        epaper.images.push(...newImages);
      }

      epaper.totalPages = epaper.images.length;
    }

    // Update total pages: if no images, check PDF
    if (epaper.images.length === 0 && epaper.pdf) {
      epaper.totalPages = 1;
    } else if (epaper.images.length > 0) {
      epaper.totalPages = epaper.images.length;
    } else {
      epaper.totalPages = 0;
    }

    epaper.updatedBy = userId;
    epaper.updatedAt = Date.now();

    await epaper.save();

    res.json({
      message: "ePaper updated successfully",
      epaper: {
        _id: epaper._id,
        name: epaper.name,
        date: epaper.date,
        totalPages: epaper.totalPages,
        status: epaper.status,
        images: epaper.images,
        pdf: epaper.pdf,
      },
    });
  } catch (error) {
    console.error("Update ePaper error:", error);
    cleanupUploadedFiles(req);
    res.status(500).json({
      message: "Server error updating ePaper",
    });
  }
};

// Get all ePapers with date validation
exports.getAllEpapers = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const search = req.query.search || "";
    const status = req.query.status;
    const startDate = req.query.startDate;
    const endDate = req.query.endDate;

    let query = {};

    if (search) {
      query.name = { $regex: search, $options: "i" };
    }

    if (status) {
      query.status = status;
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.date.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.date.$lte = end;
      }
    }

    const total = await Epaper.countDocuments(query);
    const epapers = await Epaper.find(query)
      .select("-__v")
      .sort({ date: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("createdBy", "fullName email")
      .populate("updatedBy", "fullName email")
      .lean();

    res.json({
      epapers,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Get all ePapers error:", error);
    res.status(500).json({
      message: "Server error fetching ePapers",
    });
  }
};

// Other functions remain the same...
exports.getEpaperById = async (req, res) => {
  try {
    const epaper = await Epaper.findById(req.params.id)
      .populate("createdBy", "fullName email")
      .populate("updatedBy", "fullName email")
      .lean();

    if (!epaper) {
      return res.status(404).json({
        message: "ePaper not found",
      });
    }

    res.json(epaper);
  } catch (error) {
    console.error("Get ePaper error:", error);
    res.status(500).json({
      message: "Server error fetching ePaper",
    });
  }
};

exports.deleteImage = async (req, res) => {
  try {
    const { id, imageId } = req.params;

    const epaper = await Epaper.findById(id);
    if (!epaper) {
      return res.status(404).json({
        message: "ePaper not found",
      });
    }

    const imageIndex = epaper.images.findIndex(
      (img) => img._id.toString() === imageId
    );

    if (imageIndex === -1) {
      return res.status(404).json({
        message: "Image not found",
      });
    }

    const imageToDelete = epaper.images[imageIndex];

    // Delete file
    if (imageToDelete.imageUrl && fs.existsSync(imageToDelete.imageUrl)) {
      fs.unlinkSync(imageToDelete.imageUrl);
    }

    // Remove from array
    epaper.images.splice(imageIndex, 1);

    // Reassign page numbers
    epaper.images.forEach((img, idx) => {
      img.pageNumber = idx + 1;
    });

    epaper.totalPages = epaper.images.length;
    epaper.updatedAt = Date.now();

    await epaper.save();

    res.json({
      message: "Image deleted successfully",
      epaper: {
        _id: epaper._id,
        totalPages: epaper.totalPages,
        images: epaper.images,
      },
    });
  } catch (error) {
    console.error("Delete image error:", error);
    res.status(500).json({
      message: "Server error deleting image",
    });
  }
};

exports.reorderImages = async (req, res) => {
  try {
    const { id } = req.params;
    const { imageOrder } = req.body;

    if (!imageOrder || !Array.isArray(imageOrder)) {
      return res.status(400).json({
        message: "Image order array is required",
      });
    }

    const epaper = await Epaper.findById(id);
    if (!epaper) {
      return res.status(404).json({
        message: "ePaper not found",
      });
    }

    // Create a map of images by ID
    const imageMap = new Map();
    epaper.images.forEach((img) => {
      imageMap.set(img._id.toString(), img);
    });

    // Reorder images according to imageOrder
    const reorderedImages = [];
    imageOrder.forEach((imageId, index) => {
      const image = imageMap.get(imageId);
      if (image) {
        image.pageNumber = index + 1;
        reorderedImages.push(image);
      }
    });

    // Add any images not in the order array
    epaper.images.forEach((img) => {
      if (!imageOrder.includes(img._id.toString())) {
        img.pageNumber = reorderedImages.length + 1;
        reorderedImages.push(img);
      }
    });

    epaper.images = reorderedImages;
    epaper.updatedAt = Date.now();
    await epaper.save();

    res.json({
      message: "Images reordered successfully",
      images: epaper.images,
    });
  } catch (error) {
    console.error("Reorder images error:", error);
    res.status(500).json({
      message: "Server error reordering images",
    });
  }
};

exports.getEpaperByDate = async (req, res) => {
  try {
    const { date } = req.query;

    if (!date) {
      return res.status(400).json({
        message: "Date is required (YYYY-MM-DD)",
      });
    }

    const start = new Date(date);
    start.setHours(0, 0, 0, 0);

    const end = new Date(date);
    end.setHours(23, 59, 59, 999);

    const epaper = await Epaper.findOne({
      date: { $gte: start, $lte: end },
      status: "published",
    })
      .sort({ createdAt: -1 })
      .lean();

    if (!epaper) {
      return res.status(404).json({
        message: "No ePaper found for this date",
      });
    }

    res.json(epaper);
  } catch (error) {
    console.error("Get ePaper by date error:", error);
    res.status(500).json({
      message: "Server error fetching ePaper by date",
    });
  }
};

exports.getEpapersByDateRange = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        message: "startDate and endDate are required (YYYY-MM-DD)",
      });
    }

    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);

    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const epapers = await Epaper.find({
      date: { $gte: start, $lte: end },
    })
      .sort({ date: -1 })
      .lean();

    res.json({
      count: epapers.length,
      epapers,
    });
  } catch (error) {
    console.error("Get ePapers by date range error:", error);
    res.status(500).json({
      message: "Server error fetching ePapers by date range",
    });
  }
};
exports.deleteEpaper = async (req, res) => {
  try {
    const { id } = req.params;

    const epaper = await Epaper.findById(id);
    if (!epaper) {
      return res.status(404).json({
        message: "ePaper not found",
      });
    }

    // Delete image files
    if (epaper.images.length > 0) {
      epaper.images.forEach((image) => {
        if (image.imageUrl && fs.existsSync(image.imageUrl)) {
          fs.unlinkSync(image.imageUrl);
        }
      });
    }

    // Delete PDF file
    if (epaper.pdf && epaper.pdf.fileUrl && fs.existsSync(epaper.pdf.fileUrl)) {
      fs.unlinkSync(epaper.pdf.fileUrl);
    }

    // Try to clean up empty directories
    const imageDateFolder = getImageDateFolderPath(epaper.date);
    const pdfDateFolder = getPdfDateFolderPath(epaper.date);

    [imageDateFolder, pdfDateFolder].forEach((folder) => {
      try {
        if (fs.existsSync(folder) && fs.readdirSync(folder).length === 0) {
          fs.rmSync(folder, { recursive: true, force: true });
        }
      } catch (err) {
        console.log("Could not remove directory:", err.message);
      }
    });

    await Epaper.findByIdAndDelete(id);

    res.json({
      message: "ePaper deleted successfully",
    });
  } catch (error) {
    console.error("Delete ePaper error:", error);
    res.status(500).json({
      message: "Server error deleting ePaper",
    });
  }
};
