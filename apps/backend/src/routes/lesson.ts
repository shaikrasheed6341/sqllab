import { Router } from "express";
import {
  getAllLessons,
  getLessonById,
  getLessonBySlug,
  getLessonExercises,
  createLesson,
  updateLesson,
  deleteLesson
} from "../controller/lesson.js";

const router = Router();

router.get("/", getAllLessons);
router.get("/slug/:slug", getLessonBySlug);
router.get("/:id/exercises", getLessonExercises);
router.get("/:id", getLessonById);
router.post("/", createLesson);
router.put("/:id", updateLesson);
router.patch("/:id", updateLesson);
router.delete("/:id", deleteLesson);

export default router;
