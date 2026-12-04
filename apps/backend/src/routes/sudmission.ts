import { Router } from "express";
import {
  sudmitted,
  status,
  getSubmissionById,
  getAllSubmissions,
} from "../controller/sudmission.js";

const router = Router();

// POST endpoints
router.post("/sudmitted", sudmitted);
router.post("/", sudmitted);

// GET status endpoints
router.get("/status", status);
router.get("/staus", status);
router.get("/status/:id", status);
router.get("/:submissionId", getSubmissionById);

// Standard REST endpoints
router.get("/", getAllSubmissions);

export default router;
