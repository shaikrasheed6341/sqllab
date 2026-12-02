export type DifficultyLevel = "EASY" | "MEDIUM" | "HARD";
export type LessonStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED" | string;

export interface lessons {
  id: number;
  title: string;
  slug: string;
  description: string;
  difficulty: string;
  status: string;
  position?: number;
  created_at: Date;
  updated_at?: Date;
  // Typo aliases for backwards compatibility
  tittle?: string;
  updatea_at?: Date;
}

export interface LessonType {
  id: number;
  title: string;
  slug: string;
  description: string;
  difficulty: DifficultyLevel;
  status: LessonStatus;
  position: number;
  created_at: Date;
  updated_at: Date;
}

export interface CreateLessonInput {
  title: string;
  slug?: string;
  description: string;
  difficulty?: DifficultyLevel;
  status?: LessonStatus;
  position?: number;
}

export interface UpdateLessonInput {
  title?: string;
  slug?: string;
  description?: string;
  difficulty?: DifficultyLevel;
  status?: LessonStatus;
  position?: number;
}
