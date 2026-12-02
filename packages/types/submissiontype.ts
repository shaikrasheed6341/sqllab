export interface SubmissionType {
  id: string;
  user_id: number;
  exercise_id: number;
  submitted_sql: string;
  status: string;
  execution_time_ms: number | null;
  error_message?: string | null;
  actual_output?: any;
  created_at: Date;
}

export interface CreateSubmissionInput {
  user_id: number;
  exercise_id: number;
  submitted_sql: string;
  status?: string;
  execution_time_ms?: number | null;
}
