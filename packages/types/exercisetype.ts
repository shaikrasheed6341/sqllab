export interface ExerciseType {
  id: number;
  lesson_id: number;
  dataset_id: string | null;
  question: string;
  expected_output: any;
  position: number;
  created_at: Date;
}

export interface CreateExerciseInput {
  lesson_id: number;
  dataset_id?: string | null;
  question: string;
  expected_output?: any;
  position?: number;
}

export interface UpdateExerciseInput {
  lesson_id?: number;
  dataset_id?: string | null;
  question?: string;
  expected_output?: any;
  position?: number;
}

export interface DatasetType {
  id: string;
  name: string;
  description: string | null;
  seed_sql: string;
  asset_url: string | null;
  created_at: Date;
}
