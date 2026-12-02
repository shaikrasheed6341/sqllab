import type { Request, Response } from "express";
import { db, lessons, exercises, eq, ilike, or, and, asc, desc, sql } from "db";

const VALID_DIFFICULTIES = ["EASY", "MEDIUM", "HARD"] as const;
type Difficulty = (typeof VALID_DIFFICULTIES)[number];

const slugify = (text: string): string => {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

// GET /lesson or /lessons
export const getAllLessons = async (req: Request, res: Response): Promise<void> => {
  try {
    const { difficulty, status, search, limit, offset, sortBy, sortOrder } = req.query;

    const conditions = [];

    if (typeof difficulty === "string") {
      const upperDiff = difficulty.toUpperCase();
      if (VALID_DIFFICULTIES.includes(upperDiff as Difficulty)) {
        conditions.push(eq(lessons.difficulty, upperDiff as Difficulty));
      }
    }

    if (typeof status === "string" && status.trim() !== "") {
      conditions.push(eq(lessons.status, status.trim().toUpperCase()));
    }

    if (typeof search === "string" && search.trim() !== "") {
      const searchTerm = `%${search.trim()}%`;
      conditions.push(or(ilike(lessons.title, searchTerm), ilike(lessons.description, searchTerm)));
    }

    const queryLimit = limit ? Math.min(Math.max(1, Number(limit)), 100) : 50;
    const queryOffset = offset ? Math.max(0, Number(offset)) : 0;

    const query = db.select().from(lessons);
    if (conditions.length > 0) {
      query.where(and(...conditions));
    }

    const isDesc = String(sortOrder).toLowerCase() === "desc";
    if (sortBy === "id") {
      query.orderBy(isDesc ? desc(lessons.id) : asc(lessons.id));
    } else if (sortBy === "title") {
      query.orderBy(isDesc ? desc(lessons.title) : asc(lessons.title));
    } else {
      query.orderBy(isDesc ? desc(lessons.position) : asc(lessons.position));
    }

    const list = await query.limit(queryLimit).offset(queryOffset);

    res.status(200).json({
      success: true,
      count: list.length,
      data: list
    });
  } catch (error: any) {
    console.error("Error fetching lessons:", error);
    res.status(500).json({ success: false, message: "Failed to fetch lessons", error: error.message });
  }
};

// GET /lesson/:id or /lessons/:id
export const getLessonById = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: "Invalid lesson ID. ID must be a positive integer." });
      return;
    }

    const [foundLesson] = await db.select().from(lessons).where(eq(lessons.id, id));

    if (!foundLesson) {
      res.status(404).json({ success: false, message: `Lesson with ID ${id} not found` });
      return;
    }

    res.status(200).json({ success: true, data: foundLesson });
  } catch (error: any) {
    console.error("Error fetching lesson:", error);
    res.status(500).json({ success: false, message: "Failed to fetch lesson", error: error.message });
  }
};

// GET /lesson/slug/:slug or /lessons/slug/:slug
export const getLessonBySlug = async (req: Request, res: Response): Promise<void> => {
  try {
    const { slug } = req.params;
    if (!slug || typeof slug !== "string" || slug.trim() === "") {
      res.status(400).json({ success: false, message: "Invalid slug parameter" });
      return;
    }

    const [foundLesson] = await db
      .select()
      .from(lessons)
      .where(eq(lessons.slug, slug.trim()));

    if (!foundLesson) {
      res.status(404).json({ success: false, message: `Lesson with slug '${slug}' not found` });
      return;
    }

    res.status(200).json({ success: true, data: foundLesson });
  } catch (error: any) {
    console.error("Error fetching lesson by slug:", error);
    res.status(500).json({ success: false, message: "Failed to fetch lesson", error: error.message });
  }
};

// GET /lesson/:id/exercises or /lessons/:id/exercises
export const getLessonExercises = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: "Invalid lesson ID. ID must be a positive integer." });
      return;
    }

    const [foundLesson] = await db.select().from(lessons).where(eq(lessons.id, id));
    if (!foundLesson) {
      res.status(404).json({ success: false, message: `Lesson with ID ${id} not found` });
      return;
    }

    const exerciseList = await db
      .select()
      .from(exercises)
      .where(eq(exercises.lesson_id, id))
      .orderBy(asc(exercises.position));

    res.status(200).json({
      success: true,
      count: exerciseList.length,
      data: exerciseList
    });
  } catch (error: any) {
    console.error("Error fetching lesson exercises:", error);
    res.status(500).json({ success: false, message: "Failed to fetch lesson exercises", error: error.message });
  }
};

// POST /lesson or /lessons
export const createLesson = async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, slug, description, difficulty, status, position } = req.body;

    if (!title || typeof title !== "string" || title.trim() === "") {
      res.status(400).json({ success: false, message: "Title is required and must be a non-empty string" });
      return;
    }

    if (!description || typeof description !== "string" || description.trim() === "") {
      res.status(400).json({ success: false, message: "Description is required" });
      return;
    }

    const trimmedTitle = title.trim();
    const finalSlug = slug && typeof slug === "string" && slug.trim() !== ""
      ? slugify(slug)
      : slugify(trimmedTitle);

    if (!finalSlug) {
      res.status(400).json({ success: false, message: "Unable to generate a valid slug from the title" });
      return;
    }

    let diff: Difficulty = "EASY";
    if (difficulty) {
      const upper = String(difficulty).toUpperCase();
      if (!VALID_DIFFICULTIES.includes(upper as Difficulty)) {
        res.status(400).json({
          success: false,
          message: `Difficulty must be one of: ${VALID_DIFFICULTIES.join(", ")}`
        });
        return;
      }
      diff = upper as Difficulty;
    }

    const [existing] = await db
      .select()
      .from(lessons)
      .where(or(eq(lessons.title, trimmedTitle), eq(lessons.slug, finalSlug)));

    if (existing) {
      res.status(409).json({
        success: false,
        message: existing.title === trimmedTitle
          ? "A lesson with this title already exists"
          : "A lesson with this slug already exists"
      });
      return;
    }

    let finalPosition = position;
    if (typeof finalPosition !== "number") {
      const [maxResult] = await db
        .select({ max: sql<number>`COALESCE(MAX(${lessons.position}), 0)` })
        .from(lessons);
      finalPosition = Number(maxResult?.max ?? 0) + 1;
    }

    const [newLesson] = await db
      .insert(lessons)
      .values({
        title: trimmedTitle,
        slug: finalSlug,
        description: description.trim(),
        difficulty: diff,
        status: status ? String(status).toUpperCase() : "DRAFT",
        position: finalPosition
      })
      .returning();

    res.status(201).json({
      success: true,
      message: "Lesson created successfully",
      data: newLesson
    });
  } catch (error: any) {
    console.error("Error creating lesson:", error);
    if (error.code === "23505") {
      res.status(409).json({ success: false, message: "A lesson with this title or slug already exists" });
      return;
    }
    res.status(500).json({ success: false, message: "Failed to create lesson", error: error.message });
  }
};

// PUT /lesson/:id or PATCH /lesson/:id
export const updateLesson = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: "Invalid lesson ID. ID must be a positive integer." });
      return;
    }

    const { title, slug, description, difficulty, status, position } = req.body;

    if (
      title === undefined &&
      slug === undefined &&
      description === undefined &&
      difficulty === undefined &&
      status === undefined &&
      position === undefined
    ) {
      res.status(400).json({
        success: false,
        message: "At least one field must be provided for update"
      });
      return;
    }

    const [existing] = await db.select().from(lessons).where(eq(lessons.id, id));
    if (!existing) {
      res.status(404).json({ success: false, message: `Lesson with ID ${id} not found` });
      return;
    }

    const updateData: Partial<typeof lessons.$inferInsert> = {
      updated_at: new Date()
    };

    if (title !== undefined) {
      if (typeof title !== "string" || title.trim() === "") {
        res.status(400).json({ success: false, message: "Title must be a non-empty string" });
        return;
      }
      const trimmedTitle = title.trim();
      const [titleConflict] = await db
        .select()
        .from(lessons)
        .where(and(eq(lessons.title, trimmedTitle), sql`${lessons.id} != ${id}`));

      if (titleConflict) {
        res.status(409).json({ success: false, message: "A lesson with this title already exists" });
        return;
      }
      updateData.title = trimmedTitle;
    }

    if (slug !== undefined) {
      const generatedSlug = slugify(String(slug));
      if (!generatedSlug) {
        res.status(400).json({ success: false, message: "Invalid slug format" });
        return;
      }
      const [slugConflict] = await db
        .select()
        .from(lessons)
        .where(and(eq(lessons.slug, generatedSlug), sql`${lessons.id} != ${id}`));

      if (slugConflict) {
        res.status(409).json({ success: false, message: "A lesson with this slug already exists" });
        return;
      }
      updateData.slug = generatedSlug;
    }

    if (description !== undefined) {
      if (typeof description !== "string") {
        res.status(400).json({ success: false, message: "Description must be a string" });
        return;
      }
      updateData.description = description.trim();
    }

    if (difficulty !== undefined) {
      const upper = String(difficulty).toUpperCase();
      if (!VALID_DIFFICULTIES.includes(upper as Difficulty)) {
        res.status(400).json({
          success: false,
          message: `Difficulty must be one of: ${VALID_DIFFICULTIES.join(", ")}`
        });
        return;
      }
      updateData.difficulty = upper as Difficulty;
    }

    if (status !== undefined) {
      updateData.status = String(status).toUpperCase();
    }

    if (position !== undefined) {
      const numPos = Number(position);
      if (isNaN(numPos)) {
        res.status(400).json({ success: false, message: "Position must be a number" });
        return;
      }
      updateData.position = numPos;
    }

    const [updatedLesson] = await db
      .update(lessons)
      .set(updateData)
      .where(eq(lessons.id, id))
      .returning();

    res.status(200).json({
      success: true,
      message: "Lesson updated successfully",
      data: updatedLesson
    });
  } catch (error: any) {
    console.error("Error updating lesson:", error);
    if (error.code === "23505") {
      res.status(409).json({ success: false, message: "A lesson with this title or slug already exists" });
      return;
    }
    res.status(500).json({ success: false, message: "Failed to update lesson", error: error.message });
  }
};

// DELETE /lesson/:id or /lessons/:id
export const deleteLesson = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: "Invalid lesson ID. ID must be a positive integer." });
      return;
    }

    const [deletedLesson] = await db.delete(lessons).where(eq(lessons.id, id)).returning();

    if (!deletedLesson) {
      res.status(404).json({ success: false, message: `Lesson with ID ${id} not found` });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Lesson deleted successfully",
      data: deletedLesson
    });
  } catch (error: any) {
    console.error("Error deleting lesson:", error);
    res.status(500).json({ success: false, message: "Failed to delete lesson", error: error.message });
  }
};
