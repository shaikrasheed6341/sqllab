export type Lesson = { id: number; title: string; slug: string; description: string; difficulty: string; status: string; position: number }
export type Exercise = { id: number; lesson_id: number; title: string; question: string; instructions?: string; starter_sql?: string; difficulty: string; position: number; lesson_title?: string }
export type Learner = { id: number; name: string; email: string }
export type Submission = { id: string; status: string; exercise_id?: number; created_at?: string; error_message?: string; actual_output?: unknown; execution_time_ms?: number }
export type ExerciseDetails = { dataset?: { name?: string; description?: string; seed_sql?: string } | null; instructions?: string; hints?: string[] | null; solution_sql?: string; explanation?: string; expected_output?: unknown }
export type ProgressSummary = { submitted: number; solved: number; passRate: number; averageRunMs: number; activity: { day: string; count: number }[] }
