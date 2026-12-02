import type { Request, Response } from "express";
import { db, exercises, lessons, datasets, eq, ilike, and, or, asc, desc, sql } from "db";

// GET /exercise or /exercises
// Supports filters: lesson_id, search, limit, offset
export const getAllExercises = async (req: Request, res: Response): Promise<void> => {
  try {
    const { lesson_id, search, limit, offset } = req.query;

    const conditions = [];

    if (lesson_id) {
      const lessonIdNum = Number(lesson_id);
      if (!isNaN(lessonIdNum) && lessonIdNum > 0) {
        conditions.push(eq(exercises.lesson_id, lessonIdNum));
      }
    }

    if (typeof search === "string" && search.trim() !== "") {
      const term = `%${search.trim()}%`;
      conditions.push(ilike(exercises.question, term));
    }

    const queryLimit = limit ? Math.min(Math.max(1, Number(limit)), 100) : 50;
    const queryOffset = offset ? Math.max(0, Number(offset)) : 0;

    const query = db
      .select({
        id: exercises.id,
        lesson_id: exercises.lesson_id,
        dataset_id: exercises.dataset_id,
        question: exercises.question,
        expected_output: exercises.expected_output,
        position: exercises.position,
        created_at: exercises.created_at,
        lesson_title: lessons.title,
        lesson_difficulty: lessons.difficulty,
        dataset_name: datasets.name,
      })
      .from(exercises)
      .leftJoin(lessons, eq(exercises.lesson_id, lessons.id))
      .leftJoin(datasets, eq(exercises.dataset_id, datasets.id));

    if (conditions.length > 0) {
      query.where(and(...conditions));
    }

    const list = await query
      .orderBy(asc(exercises.position))
      .limit(queryLimit)
      .offset(queryOffset);

    res.status(200).json({
      success: true,
      count: list.length,
      data: list,
    });
  } catch (error: any) {
    console.error("Error fetching exercises:", error);
    res.status(500).json({ success: false, message: "Failed to fetch exercises", error: error.message });
  }
};

// GET /exercise/:id or /exercises/:id
export const getExerciseById = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: "Invalid exercise ID. ID must be a positive integer." });
      return;
    }

    const [exercise] = await db
      .select({
        id: exercises.id,
        lesson_id: exercises.lesson_id,
        dataset_id: exercises.dataset_id,
        question: exercises.question,
        expected_output: exercises.expected_output,
        position: exercises.position,
        created_at: exercises.created_at,
        lesson_title: lessons.title,
        lesson_slug: lessons.slug,
        lesson_difficulty: lessons.difficulty,
        dataset_name: datasets.name,
        dataset_description: datasets.description,
        dataset_seed_sql: datasets.seed_sql,
      })
      .from(exercises)
      .leftJoin(lessons, eq(exercises.lesson_id, lessons.id))
      .leftJoin(datasets, eq(exercises.dataset_id, datasets.id))
      .where(eq(exercises.id, id));

    if (!exercise) {
      res.status(404).json({ success: false, message: `Exercise with ID ${id} not found` });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        id: exercise.id,
        lesson_id: exercise.lesson_id,
        dataset_id: exercise.dataset_id,
        question: exercise.question,
        expected_output: exercise.expected_output,
        position: exercise.position,
        created_at: exercise.created_at,
        lesson: {
          id: exercise.lesson_id,
          title: exercise.lesson_title,
          slug: exercise.lesson_slug,
          difficulty: exercise.lesson_difficulty,
        },
        dataset: exercise.dataset_id
          ? {
              id: exercise.dataset_id,
              name: exercise.dataset_name,
              description: exercise.dataset_description,
              seed_sql: exercise.dataset_seed_sql,
            }
          : null,
      },
    });
  } catch (error: any) {
    console.error("Error fetching exercise:", error);
    res.status(500).json({ success: false, message: "Failed to fetch exercise", error: error.message });
  }
};

// GET /exercise/lesson/:lessonId or /exercises/lesson/:lessonId
export const getExercisesByLessonId = async (req: Request, res: Response): Promise<void> => {
  try {
    const lessonId = Number(req.params.lessonId);
    if (isNaN(lessonId) || lessonId <= 0) {
      res.status(400).json({ success: false, message: "Invalid lesson ID. ID must be a positive integer." });
      return;
    }

    const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
    if (!lesson) {
      res.status(404).json({ success: false, message: `Lesson with ID ${lessonId} not found` });
      return;
    }

    const list = await db
      .select({
        id: exercises.id,
        lesson_id: exercises.lesson_id,
        dataset_id: exercises.dataset_id,
        question: exercises.question,
        expected_output: exercises.expected_output,
        position: exercises.position,
        created_at: exercises.created_at,
        dataset_name: datasets.name,
        dataset_description: datasets.description,
        dataset_seed_sql: datasets.seed_sql,
      })
      .from(exercises)
      .leftJoin(datasets, eq(exercises.dataset_id, datasets.id))
      .where(eq(exercises.lesson_id, lessonId))
      .orderBy(asc(exercises.position));

    res.status(200).json({
      success: true,
      count: list.length,
      lesson: {
        id: lesson.id,
        title: lesson.title,
        slug: lesson.slug,
        difficulty: lesson.difficulty,
      },
      data: list,
    });
  } catch (error: any) {
    console.error("Error fetching lesson exercises:", error);
    res.status(500).json({ success: false, message: "Failed to fetch lesson exercises", error: error.message });
  }
};

// GET /exercise/:id/dataset - For learners to inspect the dataset & seed data to solve the exercise
export const getExerciseDatasetData = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: "Invalid exercise ID" });
      return;
    }

    const [exercise] = await db
      .select({
        id: exercises.id,
        dataset_id: exercises.dataset_id,
        question: exercises.question,
        dataset_name: datasets.name,
        dataset_description: datasets.description,
        dataset_seed_sql: datasets.seed_sql,
      })
      .from(exercises)
      .leftJoin(datasets, eq(exercises.dataset_id, datasets.id))
      .where(eq(exercises.id, id));

    if (!exercise) {
      res.status(404).json({ success: false, message: `Exercise with ID ${id} not found` });
      return;
    }

    if (!exercise.dataset_id) {
      res.status(200).json({
        success: true,
        message: "No specific dataset attached to this exercise",
        exercise_id: id,
        dataset: null,
      });
      return;
    }

    res.status(200).json({
      success: true,
      exercise_id: id,
      question: exercise.question,
      dataset: {
        id: exercise.dataset_id,
        name: exercise.dataset_name,
        description: exercise.dataset_description,
        seed_sql: exercise.dataset_seed_sql,
      },
    });
  } catch (error: any) {
    console.error("Error fetching exercise dataset data:", error);
    res.status(500).json({ success: false, message: "Failed to fetch dataset data", error: error.message });
  }
};

// POST /exercise or /exercises
export const createExercise = async (req: Request, res: Response): Promise<void> => {
  try {
    const { lesson_id, dataset_id, question, expected_output, position } = req.body;

    if (!lesson_id || typeof lesson_id !== "number") {
      res.status(400).json({ success: false, message: "lesson_id is required and must be a number" });
      return;
    }

    if (!question || typeof question !== "string" || question.trim() === "") {
      res.status(400).json({ success: false, message: "question is required and must be a non-empty string" });
      return;
    }

    // Verify lesson exists
    const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lesson_id));
    if (!lesson) {
      res.status(404).json({ success: false, message: `Lesson with ID ${lesson_id} not found` });
      return;
    }

    // Verify dataset exists if provided
    if (dataset_id) {
      const [dataset] = await db.select().from(datasets).where(eq(datasets.id, dataset_id));
      if (!dataset) {
        res.status(404).json({ success: false, message: `Dataset with ID ${dataset_id} not found` });
        return;
      }
    }

    let finalPosition = position;
    if (typeof finalPosition !== "number") {
      const [maxPos] = await db
        .select({ max: sql<number>`COALESCE(MAX(${exercises.position}), 0)` })
        .from(exercises)
        .where(eq(exercises.lesson_id, lesson_id));
      finalPosition = Number(maxPos?.max ?? 0) + 1;
    }

    const [created] = await db
      .insert(exercises)
      .values({
        lesson_id,
        dataset_id: dataset_id || null,
        question: question.trim(),
        expected_output: expected_output ?? null,
        position: finalPosition,
      })
      .returning();

    res.status(201).json({
      success: true,
      message: "Exercise created successfully",
      data: created,
    });
  } catch (error: any) {
    console.error("Error creating exercise:", error);
    res.status(500).json({ success: false, message: "Failed to create exercise", error: error.message });
  }
};

// PUT /exercise/:id or PATCH /exercise/:id
export const updateExercise = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: "Invalid exercise ID. ID must be a positive integer." });
      return;
    }

    const { lesson_id, dataset_id, question, expected_output, position } = req.body;

    if (
      lesson_id === undefined &&
      dataset_id === undefined &&
      question === undefined &&
      expected_output === undefined &&
      position === undefined
    ) {
      res.status(400).json({ success: false, message: "At least one field must be provided for update" });
      return;
    }

    const [existing] = await db.select().from(exercises).where(eq(exercises.id, id));
    if (!existing) {
      res.status(404).json({ success: false, message: `Exercise with ID ${id} not found` });
      return;
    }

    const updateData: Partial<typeof exercises.$inferInsert> = {};

    if (lesson_id !== undefined) {
      const [lesson] = await db.select().from(lessons).where(eq(lessons.id, Number(lesson_id)));
      if (!lesson) {
        res.status(404).json({ success: false, message: `Lesson with ID ${lesson_id} not found` });
        return;
      }
      updateData.lesson_id = Number(lesson_id);
    }

    if (dataset_id !== undefined) {
      if (dataset_id !== null) {
        const [dataset] = await db.select().from(datasets).where(eq(datasets.id, dataset_id));
        if (!dataset) {
          res.status(404).json({ success: false, message: `Dataset with ID ${dataset_id} not found` });
          return;
        }
      }
      updateData.dataset_id = dataset_id;
    }

    if (question !== undefined) {
      if (typeof question !== "string" || question.trim() === "") {
        res.status(400).json({ success: false, message: "question must be a non-empty string" });
        return;
      }
      updateData.question = question.trim();
    }

    if (expected_output !== undefined) {
      updateData.expected_output = expected_output;
    }

    if (position !== undefined) {
      const posNum = Number(position);
      if (isNaN(posNum)) {
        res.status(400).json({ success: false, message: "position must be a valid number" });
        return;
      }
      updateData.position = posNum;
    }

    const [updated] = await db
      .update(exercises)
      .set(updateData)
      .where(eq(exercises.id, id))
      .returning();

    res.status(200).json({
      success: true,
      message: "Exercise updated successfully",
      data: updated,
    });
  } catch (error: any) {
    console.error("Error updating exercise:", error);
    res.status(500).json({ success: false, message: "Failed to update exercise", error: error.message });
  }
};

// DELETE /exercise/:id or /exercises/:id
export const deleteExercise = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: "Invalid exercise ID. ID must be a positive integer." });
      return;
    }

    const [deleted] = await db.delete(exercises).where(eq(exercises.id, id)).returning();

    if (!deleted) {
      res.status(404).json({ success: false, message: `Exercise with ID ${id} not found` });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Exercise deleted successfully",
      data: deleted,
    });
  } catch (error: any) {
    console.error("Error deleting exercise:", error);
    res.status(500).json({ success: false, message: "Failed to delete exercise", error: error.message });
  }
};
