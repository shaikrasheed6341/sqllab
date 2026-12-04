export type ExerciseTypeEnum =
  | "QUERY"
  | "DDL"
  | "DML"
  | "TRANSACTION"
  | "INDEX"
  | "FUNCTION"
  | "PROCEDURE"
  | "TRIGGER";

export interface ExerciseType {
  id: number;
  lesson_id: number;
  dataset_id: string | null;
  title: string;
  slug: string;
  question: string;
  instructions: string | null;
  starter_sql: string | null;
  hints: string[] | null;
  solution_sql: string;
  explanation: string;
  exercise_type: ExerciseTypeEnum;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  status: string;
  position: number;
  created_at: Date;
  updated_at: Date;
}

export interface ExerciseTestCaseType {
  id: number;
  exercise_id: number;
  input_sql: string | null;
  expected_output: any;
  expected_schema_state: any;
  expected_data_state: any;
  expected_error: string | null;
  is_hidden: boolean;
  order_sensitive: boolean;
  tolerant: boolean;
  position: number;
  created_at: Date;
}

export interface CreateExerciseInput {
  lesson_id: number;
  dataset_id?: string | null;
  title: string;
  slug?: string;
  question: string;
  instructions?: string | null;
  starter_sql?: string | null;
  hints?: string[] | null;
  solution_sql: string;
  explanation: string;
  exercise_type?: ExerciseTypeEnum;
  difficulty?: "EASY" | "MEDIUM" | "HARD";
  status?: string;
  position?: number;
  expected_output?: any;
  order_sensitive?: boolean;
  tolerant?: boolean;
}

export interface UpdateExerciseInput {
  lesson_id?: number;
  dataset_id?: string | null;
  title?: string;
  slug?: string;
  question?: string;
  instructions?: string | null;
  starter_sql?: string | null;
  hints?: string[] | null;
  solution_sql?: string;
  explanation?: string;
  exercise_type?: ExerciseTypeEnum;
  difficulty?: "EASY" | "MEDIUM" | "HARD";
  status?: string;
  position?: number;
  expected_output?: any;
  order_sensitive?: boolean;
  tolerant?: boolean;
}

export interface DatasetType {
  id: string;
  name: string;
  description: string | null;
  seed_sql: string;
  asset_url: string | null;
  created_at: Date;
}
