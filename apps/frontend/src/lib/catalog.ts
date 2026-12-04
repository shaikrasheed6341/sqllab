import type { Exercise, Lesson } from '../types'

export const API = import.meta.env.VITE_API_URL 
export const sampleLessons: Lesson[] = [
  { id: 1, title: 'SQL foundations', slug: 'sql-foundations', description: 'Get comfortable selecting, filtering, and sorting real data.', difficulty: 'EASY', status: 'PUBLISHED', position: 1 },
  { id: 2, title: 'Joins that make sense', slug: 'joins', description: 'Connect related tables and uncover the story between them.', difficulty: 'MEDIUM', status: 'PUBLISHED', position: 2 },
  { id: 3, title: 'Make your data useful', slug: 'aggregations', description: 'Summarize data with grouping, aggregates, and clear logic.', difficulty: 'MEDIUM', status: 'PUBLISHED', position: 3 },
]
export const sampleExercises: Exercise[] = [
  { id: 1, lesson_id: 1, title: 'Meet your customers', question: 'Select every column from the customers table to get a feel for the data.', instructions: 'Start with a simple SELECT statement. You can use the preview below as a guide.', starter_sql: 'SELECT *\nFROM customers\nLIMIT 10;', difficulty: 'EASY', position: 1, lesson_title: 'SQL foundations' },
  { id: 2, lesson_id: 1, title: 'Find active customers', question: 'Return the names and emails of customers with an active account.', starter_sql: "SELECT name, email\nFROM customers\nWHERE status = 'active';", difficulty: 'EASY', position: 2, lesson_title: 'SQL foundations' },
]
export const starterSql = "SELECT name, email\nFROM customers\nWHERE status = 'active';"


