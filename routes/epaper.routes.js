const express = require("express");
const router = express.Router();
const epaperController = require("../controllers/epaper.controller");
const authMiddleware = require("../middleware/auth.middleware");
const { uploadEpaperFiles } = require("../middleware/upload.middleware");

//PUBLIC ROUTES (NO AUTH)

router.get("/by-date", epaperController.getEpaperByDate);

// PROTECTED ROUTES (ADMIN)
router.use(authMiddleware);

// CRUD routes
router.post("/", uploadEpaperFiles, epaperController.createEpaper);
router.get("/", epaperController.getAllEpapers);
router.get("/date-range", epaperController.getEpapersByDateRange);
router.get("/:id", epaperController.getEpaperById);
router.put("/:id", uploadEpaperFiles, epaperController.updateEpaper);
router.patch("/:id/reorder", epaperController.reorderImages); // New route for reordering
router.delete("/:id", epaperController.deleteEpaper);
router.delete("/:id/images/:imageId", epaperController.deleteImage);

module.exports = router;
