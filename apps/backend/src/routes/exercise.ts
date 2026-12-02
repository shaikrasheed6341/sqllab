import { Router } from "express";
import {
  getAllExercises,
  getExerciseById,
  getExercisesByLessonId,
  getExerciseDatasetData,
  createExercise,
  updateExercise,
  deleteExercise
} from "../controller/exercise.js";

const router = Router();

router.get("/", getAllExercises);
router.get("/lesson/:lessonId", getExercisesByLessonId);
router.get("/:id", getExerciseById);
router.get("/:id/dataset", getExerciseDatasetData);
router.post("/", createExercise);
router.put("/:id", updateExercise);
router.patch("/:id", updateExercise);
router.delete("/:id", deleteExercise);

export default router;
