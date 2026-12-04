import type { Request, Response } from "express";
import { db, user, exercises, submissions, eq, and, desc } from "db";
import { submissionQueue } from "../bullmq/queue.js";
import redis from "../config/redis.js";
// POST /sudmitted or POST /submission
export const sudmitted = async (req: Request, res: Response) => {
  const user_id = req.body?.userId ?? req.body?.user_id;
  const exercise_id = req.body?.exerciseId ?? req.body?.exercise_id;
  const submitted_sql = req.body?.submittedSql ?? req.body?.submitted_sql;
  let createdSubmissionId: string | undefined;
  try {
    // 1. Check if required fields exist
    if (user_id === undefined || user_id === null || user_id === "") {
      return res.status(400).json({
        success: false,
        message: "Missing required field: user_id is required",
      });
    }

    if (exercise_id === undefined || exercise_id === null || exercise_id === "") {
      return res.status(400).json({
        success: false,
        message: "Missing required field: exercise_id is required",
      });
    }

    if (!submitted_sql || typeof submitted_sql !== "string" || submitted_sql.trim() === "") {
      return res.status(400).json({
        success: false,
        message: "Missing required field: submitted_sql is required and cannot be empty",
      });
    }

    const userIdNum = Number(user_id);
    if (isNaN(userIdNum) || userIdNum <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid user_id: must be a positive integer",
      });
    }

    const exerciseIdNum = Number(exercise_id);
    if (isNaN(exerciseIdNum) || exerciseIdNum <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid exercise_id: must be a positive integer",
      });
    }

    // 2. Check if user exists in the database
    const [userExist] = await db.select().from(user).where(eq(user.id, userIdNum));
    if (!userExist) {
      return res.status(404).json({
        success: false,
        message: `User with id ${userIdNum} does not exist`,
      });
    }

    // 3. Check if exercise exists in the database
    const [exerciseExist] = await db.select().from(exercises).where(eq(exercises.id, exerciseIdNum));
    if (!exerciseExist) {
      return res.status(404).json({
        success: false,
        message: `Exercise with id ${exerciseIdNum} does not exist`,
      });
    }

    // Create the durable record before enqueueing; the ID is the stable polling key.
    const [newSubmission] = await db
      .insert(submissions)
      .values({
        user_id: userIdNum,
        exercise_id: exerciseIdNum,
        submitted_sql: submitted_sql.trim(),
        status: "QUEUED",
        execution_time_ms: null,
      })
      .returning();

   
    // Guard check: narrows type from `Submission | undefined` to `Submission`
    if (!newSubmission) {
      return res.status(500).json({
        success: false,
        message: "Failed to create submission in database",
      });
    }
    createdSubmissionId = newSubmission.id;
    console.log("New submission created:", newSubmission);

    // Now TypeScript knows all properties exist!
    await submissionQueue.add("evaluationsubmission", {
      submission_id: newSubmission.id,
      exercise_id: newSubmission.exercise_id,
      user_id: newSubmission.user_id,
      submitted_sql: submitted_sql.trim(),
    }, {
      jobId: newSubmission.id,
    });


    return res.status(202).json({
      success: true,
      submissionId: newSubmission.id,
      status: "QUEUED",
      data: { ...newSubmission, status: "QUEUED" },
    });
  } catch (error: any) {
    console.error("Submission error:", error);
    if (createdSubmissionId) {
      await db.update(submissions)
        .set({ status: "FAILED", error_message: "Unable to enqueue submission" })
        .where(eq(submissions.id, createdSubmissionId));
    }
    return res.status(500).json({
      success: false,
      message: "Failed to submit code",
      error: error.message,
    });
  }
};

// GET /status or GET /status/:id
export const status = async (req: Request, res: Response) => {
  try {
    const rawId = req.params.id || req.query.id;
    const submissionId = typeof rawId === "string" && rawId.trim() !== "" ? rawId.trim() : undefined;
    const user_id = req.query.user_id || req.body?.user_id;
    const exercise_id = req.query.exercise_id || req.body?.exercise_id;

    // Case 1: Looking up by submission UUID
    if (submissionId) {
      const [submission] = await db
        .select()
        .from(submissions)
        .where(eq(submissions.id, submissionId as string));

      if (!submission) {
        return res.status(404).json({
          success: false,
          message: `Submission with id ${submissionId} not found`,
        });
      }

      return res.status(200).json({
        success: true,
        data: submission,
      });
    }

    // Case 2: Looking up by user_id and exercise_id
    if (!user_id || !exercise_id) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields: please provide submission id or both user_id and exercise_id",
      });
    }

    const userIdNum = Number(user_id);
    const exerciseIdNum = Number(exercise_id);

    if (isNaN(userIdNum) || isNaN(exerciseIdNum)) {
      return res.status(400).json({
        success: false,
        message: "user_id and exercise_id must be valid numbers",
      });
    }

    const [userExist] = await db.select().from(user).where(eq(user.id, userIdNum));
    if (!userExist) {
      return res.status(404).json({
        success: false,
        message: `User with id ${userIdNum} does not exist`,
      });
    }

    const [exerciseExist] = await db.select().from(exercises).where(eq(exercises.id, exerciseIdNum));
    if (!exerciseExist) {
      return res.status(404).json({
        success: false,
        message: `Exercise with id ${exerciseIdNum} does not exist`,
      });
    }

    // Fetch the latest submission for this user and exercise
    const userSubmissions = await db
      .select()
      .from(submissions)
      .where(and(eq(submissions.user_id, userIdNum), eq(submissions.exercise_id, exerciseIdNum)))
      .orderBy(desc(submissions.created_at))
      .limit(1);

    const latestSubmission = userSubmissions[0];

    if (!latestSubmission) {
      return res.status(404).json({
        success: false,
        message: "No submissions found for this user and exercise",
      });
    }

    return res.status(200).json({
      success: true,
      data: latestSubmission,
    });
  } catch (error: any) {
    console.error("Status lookup error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch submission status",
      error: error.message,
    });
  }
};

// GET /:id - get submission by UUID
export const getSubmissionById = async (req: Request, res: Response) => {
  try {
    const id = req.params.submissionId || req.params.id;
    if (!id || typeof id !== "string") {
      return res.status(400).json({ success: false, message: "Submission ID is required" });
    }

    const [submission] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, id as string));

    if (!submission) {
      return res.status(404).json({ success: false, message: "Submission not found" });
    }

    return res.status(200).json({
      success: true,
      submissionId: submission.id,
      status: submission.status,
      output: submission.actual_output,
      error: submission.error_message,
      executionTimeMs: submission.execution_time_ms,
      data: submission,
    });
  } catch (error: any) {
    console.error("Error fetching submission:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch submission", error: error.message });
  }
};

// GET / - get all submissions (with optional filters)
export const getAllSubmissions = async (req: Request, res: Response) => {
  try {
    const { user_id, exercise_id, status: statusFilter, limit, offset } = req.query;
    const conditions = [];

    if (user_id) {
      const uNum = Number(user_id);
      if (!isNaN(uNum)) conditions.push(eq(submissions.user_id, uNum));
    }

    if (exercise_id) {
      const eNum = Number(exercise_id);
      if (!isNaN(eNum)) conditions.push(eq(submissions.exercise_id, eNum));
    }

    if (statusFilter && typeof statusFilter === "string") {
      conditions.push(eq(submissions.status, statusFilter.toUpperCase()));
    }

    const query = db.select().from(submissions);
    if (conditions.length > 0) {
      query.where(and(...conditions));
    }

    const lim = limit ? Math.min(Math.max(1, Number(limit)), 100) : 50;
    const off = offset ? Math.max(0, Number(offset)) : 0;

    const list = await query.orderBy(desc(submissions.created_at)).limit(lim).offset(off);

    return res.status(200).json({
      success: true,
      count: list.length,
      data: list,
    });
  } catch (error: any) {
    console.error("Error fetching submissions:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch submissions", error: error.message });
  }
};
