import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { db } from "./db.js";
import { lessons } from "./schema/lesson.js";
import { datasets } from "./schema/datasets.js";
import { exercises } from "./schema/exercises.js";
import { exerciseTestCases } from "./schema/exercise_test_cases.js";


const PRODUCTS_SEED_SQL = `
DROP TABLE IF EXISTS products;

CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  category VARCHAR(50) NOT NULL,
  price INTEGER NOT NULL,
  stock INTEGER NOT NULL,
  is_available BOOLEAN NOT NULL
);

INSERT INTO products (id, name, category, price, stock, is_available) VALUES
  (1, 'Wireless Mouse', 'Electronics', 450, 25, true),
  (2, 'Mechanical Keyboard', 'Electronics', 2200, 10, true),
  (3, 'Notebook A5', 'Stationery', 120, 60, true),
  (4, 'Desk Lamp', 'Home', 850, 0, false),
  (5, 'Gel Pen Pack', 'Stationery', 180, 40, true),
  (6, 'USB-C Cable', 'Electronics', 300, 5, true);
`.trim();

const ORDERS_SEED_SQL = `
DROP TABLE IF EXISTS orders;

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_name VARCHAR(100) NOT NULL,
  payment_method VARCHAR(30) NOT NULL,
  amount INTEGER NOT NULL,
  delivered_at VARCHAR(30)
);

INSERT INTO orders (id, customer_name, payment_method, amount, delivered_at) VALUES
  (1, 'Aarav', 'UPI', 450, '2026-12-01'),
  (2, 'Ananya', 'CARD', 1500, '2026-12-02'),
  (3, 'Rohan', 'UPI', 200, NULL),
  (4, 'Meera', 'CASH', 800, '2026-12-02'),
  (5, 'Karthik', 'CARD', 1000, NULL),
  (6, 'Divya', 'UPI', 120, '2026-12-03');
`.trim();

const BOOKS_SEED_SQL = `
DROP TABLE IF EXISTS books;

CREATE TABLE books (
  id INTEGER PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  author VARCHAR(100) NOT NULL,
  genre VARCHAR(50) NOT NULL,
  price INTEGER NOT NULL
);

INSERT INTO books (id, title, author, genre, price) VALUES
  (1, 'SQL From Scratch', 'Riya Sen', 'Programming', 499),
  (2, 'Clean Code Habits', 'Arjun Rao', 'Programming', 799),
  (3, 'Midnight in Hyderabad', 'Zoya Khan', 'Fiction', 299),
  (4, 'Pocket Stories', 'Kabir Das', 'Fiction', 180),
  (5, 'Deep Focus Guide', 'Neha Verma', 'Productivity', 399),
  (6, 'Modern SQL Recipes', 'Riya Sen', 'Programming', 950);
`.trim();

const SALES_SEED_SQL = `
DROP TABLE IF EXISTS sales;

CREATE TABLE sales (
  id INTEGER PRIMARY KEY,
  product_name VARCHAR(100) NOT NULL,
  department VARCHAR(50) NOT NULL,
  quantity INTEGER NOT NULL,
  total_amount INTEGER NOT NULL,
  note VARCHAR(120)
);

INSERT INTO sales (id, product_name, department, quantity, total_amount, note) VALUES
  (1, 'USB Hub', 'Electronics', 2, 1000, 'Express order'),
  (2, 'Wireless Mouse', 'Electronics', 1, 500, NULL),
  (3, 'Spiral Notebook', 'Stationery', 5, 600, 'Bulk pack'),
  (4, 'Ballpoint Pens', 'Stationery', 10, 400, NULL),
  (5, 'Desk Organizer', 'Home', 1, 900, 'Gift wrap'),
  (6, 'LED Bulb', 'Home', 4, 600, NULL);
`.trim();

async function ensureLesson(data: {
  title: string;
  slug: string;
  description: string;
  position: number;
}) {
  const [existing] = await db
    .select()
    .from(lessons)
    .where(eq(lessons.slug, data.slug));

  if (existing) return existing;

  const [created] = await db
    .insert(lessons)
    .values({
      title: data.title,
      slug: data.slug,
      description: data.description,
      difficulty: "EASY",
      status: "PUBLISHED",
      position: data.position
    })
    .returning();

  if (!created) {
    throw new Error(`Failed to create lesson: ${data.slug}`);
  }

  return created;
}

async function ensureDataset(data: {
  name: string;
  description: string;
  seed_sql: string;
}) {
  const [existing] = await db
    .select()
    .from(datasets)
    .where(eq(datasets.name, data.name));

  if (existing) return existing;

  const [created] = await db
    .insert(datasets)
    .values({
      name: data.name,
      description: data.description,
      seed_sql: data.seed_sql,
      asset_url: null
    })
    .returning();

  if (!created) {
    throw new Error(`Failed to create dataset: ${data.name}`);
  }

  return created;
}

type TestCaseSeed = {
  input_sql: string | null;
  expected_output: Record<string, unknown>[];
  is_hidden: boolean;
  order_sensitive: boolean;
  tolerant: boolean;
  position: number;
};

type ExerciseSeed = {
  lesson_id: number;
  dataset_id: string;
  title: string;
  slug: string;
  question: string;
  instructions: string;
  starter_sql: string;
  hints: string[];
  solution_sql: string;
  explanation: string;
  exercise_type: "QUERY";
  difficulty: "EASY";
  status: string;
  position: number;
  testCases: TestCaseSeed[];
};

export async function seedBeginnerQuestions() {
  console.log("Seeding 22 beginner SQL exercises...");

  const l1 = await ensureLesson({
    title: "SELECT & WHERE Basics",
    slug: "beginner-select-where-basics",
    description:
      "Read columns and rows with SELECT, then filter rows using =, <, >=, and AND.",
    position: 1
  });

  const l2 = await ensureLesson({
    title: "Filtering Lists, Ranges & NULLs",
    slug: "beginner-filtering-lists-ranges-nulls",
    description:
      "Use DISTINCT, IN, NOT IN, BETWEEN, and IS NULL on real sample rows.",
    position: 2
  });

  const l3 = await ensureLesson({
    title: "Sorting, Limiting & Text Search",
    slug: "beginner-sorting-limiting-search",
    description:
      "Combine conditions with OR, sort with ORDER BY, cap rows with LIMIT, and search text with LIKE.",
    position: 3
  });

  const l4 = await ensureLesson({
    title: "Aliases, Non-NULLs & Basic Aggregations",
    slug: "beginner-aliases-non-nulls-aggregations",
    description:
      "Rename columns with AS, filter with IS NOT NULL, and compute COUNT, SUM, AVG, and GROUP BY.",
    position: 4
  });

  const productsDs = await ensureDataset({
    name: "Beginner Products Store",
    description: "6 store items across Electronics, Stationery, and Home.",
    seed_sql: PRODUCTS_SEED_SQL
  });

  const ordersDs = await ensureDataset({
    name: "Beginner Orders Table",
    description: "6 orders with UPI, CARD, CASH, amounts, and NULL delivery dates.",
    seed_sql: ORDERS_SEED_SQL
  });

  const booksDs = await ensureDataset({
    name: "Beginner Bookstore Table",
    description: "6 books across Programming, Fiction, and Productivity.",
    seed_sql: BOOKS_SEED_SQL
  });

  const salesDs = await ensureDataset({
    name: "Beginner Sales Table",
    description: "6 sales across Electronics, Stationery, and Home with optional notes.",
    seed_sql: SALES_SEED_SQL
  });

  const allExercises: ExerciseSeed[] = [
    // --- LESSON 1 (1 to 6) ---
    {
      lesson_id: l1.id,
      dataset_id: productsDs.id,
      title: "1. Fetch All Columns with SELECT *",
      slug: "beg-01-select-all-products",
      question: "Return all columns and all rows from the `products` table.",
      instructions: "Write `SELECT * FROM products;`.",
      starter_sql: "SELECT ",
      hints: ["`*` selects every column in the table.", "The table name is `products`."],
      solution_sql: "SELECT * FROM products;",
      explanation: "`SELECT * FROM products;` returns every column and row in `products`.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 1,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { id: 1, name: "Wireless Mouse", category: "Electronics", price: 450, stock: 25, is_available: true },
            { id: 2, name: "Mechanical Keyboard", category: "Electronics", price: 2200, stock: 10, is_available: true },
            { id: 3, name: "Notebook A5", category: "Stationery", price: 120, stock: 60, is_available: true },
            { id: 4, name: "Desk Lamp", category: "Home", price: 850, stock: 0, is_available: false },
            { id: 5, name: "Gel Pen Pack", category: "Stationery", price: 180, stock: 40, is_available: true },
            { id: 6, name: "USB-C Cable", category: "Electronics", price: 300, stock: 5, is_available: true }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l1.id,
      dataset_id: productsDs.id,
      title: "2. Select Only Name and Price",
      slug: "beg-02-select-name-price",
      question: "Select only `name` and `price` for every row in `products`.",
      instructions: "Separate column names with a comma after `SELECT`.",
      starter_sql: "SELECT  FROM products;",
      hints: ["Write `name, price` after `SELECT`."],
      solution_sql: "SELECT name, price FROM products;",
      explanation: "Listing `name, price` returns only those two columns.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 2,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { name: "Wireless Mouse", price: 450 },
            { name: "Mechanical Keyboard", price: 2200 },
            { name: "Notebook A5", price: 120 },
            { name: "Desk Lamp", price: 850 },
            { name: "Gel Pen Pack", price: 180 },
            { name: "USB-C Cable", price: 300 }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l1.id,
      dataset_id: productsDs.id,
      title: "3. Filter Text with WHERE =",
      slug: "beg-03-where-category-stationery",
      question: "Find the `name` and `price` of products where `category` is `'Stationery'`.",
      instructions: "Use `WHERE category = 'Stationery'` with single quotes around `'Stationery'`.",
      starter_sql: "SELECT name, price\nFROM products\nWHERE ;",
      hints: ["Text literals in SQL use single quotes: `'Stationery'`."],
      solution_sql: "SELECT name, price FROM products WHERE category = 'Stationery';",
      explanation: "Only rows where `category` equals `'Stationery'` are returned.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 3,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { name: "Notebook A5", price: 120 },
            { name: "Gel Pen Pack", price: 180 }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l1.id,
      dataset_id: productsDs.id,
      title: "4. Filter Numbers with Less Than (<)",
      slug: "beg-04-where-price-less-than-500",
      question: "Select `id`, `name`, and `price` for products with `price` less than `500`.",
      instructions: "Use `WHERE price < 500`.",
      starter_sql: "SELECT id, name, price\nFROM products\nWHERE ;",
      hints: ["Numbers do not use quotes: `price < 500`."],
      solution_sql: "SELECT id, name, price FROM products WHERE price < 500;",
      explanation: "Returns items priced below `500` (`450`, `120`, `180`, `300`).",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 4,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { id: 1, name: "Wireless Mouse", price: 450 },
            { id: 3, name: "Notebook A5", price: 120 },
            { id: 5, name: "Gel Pen Pack", price: 180 },
            { id: 6, name: "USB-C Cable", price: 300 }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l1.id,
      dataset_id: productsDs.id,
      title: "5. Filter with Greater Than or Equal (>=)",
      slug: "beg-05-where-stock-gte-25",
      question: "Find the `name` and `stock` of products where `stock` is greater than or equal to `25`.",
      instructions: "Use `WHERE stock >= 25`.",
      starter_sql: "SELECT name, stock\nFROM products\nWHERE ;",
      hints: ["`>=` includes `25` as well as values above `25`."],
      solution_sql: "SELECT name, stock FROM products WHERE stock >= 25;",
      explanation: "Matches `Wireless Mouse` (`25`), `Notebook A5` (`60`), and `Gel Pen Pack` (`40`).",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 5,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { name: "Wireless Mouse", stock: 25 },
            { name: "Notebook A5", stock: 60 },
            { name: "Gel Pen Pack", stock: 40 }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l1.id,
      dataset_id: productsDs.id,
      title: "6. Combine Two Conditions with AND",
      slug: "beg-06-where-and-electronics-stock",
      question: "Select `name`, `category`, and `stock` where `category = 'Electronics'` AND `stock > 10`.",
      instructions: "Use `AND` between both conditions in `WHERE`.",
      starter_sql: "SELECT name, category, stock\nFROM products\nWHERE ;",
      hints: ["Both conditions must be true for a row to match."],
      solution_sql:
        "SELECT name, category, stock FROM products WHERE category = 'Electronics' AND stock > 10;",
      explanation: "Only `Wireless Mouse` is both `'Electronics'` and has `stock > 10` (`25`).",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 6,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { name: "Wireless Mouse", category: "Electronics", stock: 25 }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },

    // --- LESSON 2 (7 to 11) ---
    {
      lesson_id: l2.id,
      dataset_id: ordersDs.id,
      title: "7. Remove Duplicates with DISTINCT",
      slug: "beg-07-select-distinct-payment-method",
      question: "List each unique `payment_method` from `orders`.",
      instructions: "Use `SELECT DISTINCT payment_method FROM orders;`.",
      starter_sql: "SELECT  payment_method FROM orders;",
      hints: ["Place `DISTINCT` right after `SELECT`."],
      solution_sql: "SELECT DISTINCT payment_method FROM orders;",
      explanation: "`DISTINCT` returns `UPI`, `CARD`, and `CASH` once each.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 1,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { payment_method: "UPI" },
            { payment_method: "CARD" },
            { payment_method: "CASH" }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l2.id,
      dataset_id: ordersDs.id,
      title: "8. Match a List of Values with IN",
      slug: "beg-08-where-in-upi-card",
      question: "Select `id`, `customer_name`, and `payment_method` where `payment_method` is in `('UPI', 'CARD')`.",
      instructions: "Use `WHERE payment_method IN ('UPI', 'CARD')`.",
      starter_sql: "SELECT id, customer_name, payment_method\nFROM orders\nWHERE payment_method IN ();",
      hints: ["Put `'UPI', 'CARD'` inside the parentheses."],
      solution_sql:
        "SELECT id, customer_name, payment_method FROM orders WHERE payment_method IN ('UPI', 'CARD');",
      explanation: "Matches every order paid with `'UPI'` or `'CARD'`.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 2,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { id: 1, customer_name: "Aarav", payment_method: "UPI" },
            { id: 2, customer_name: "Ananya", payment_method: "CARD" },
            { id: 3, customer_name: "Rohan", payment_method: "UPI" },
            { id: 5, customer_name: "Karthik", payment_method: "CARD" },
            { id: 6, customer_name: "Divya", payment_method: "UPI" }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l2.id,
      dataset_id: ordersDs.id,
      title: "9. Exclude Values with NOT IN",
      slug: "beg-09-where-not-in-cash",
      question: "Select `id`, `customer_name`, and `payment_method` where `payment_method` is NOT in `('CASH')`.",
      instructions: "Use `WHERE payment_method NOT IN ('CASH')`.",
      starter_sql: "SELECT id, customer_name, payment_method\nFROM orders\nWHERE payment_method ;",
      hints: ["Write `NOT IN ('CASH')` after `payment_method`."],
      solution_sql:
        "SELECT id, customer_name, payment_method FROM orders WHERE payment_method NOT IN ('CASH');",
      explanation: "Excludes order #4 (`Meera`, `'CASH'`).",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 3,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { id: 1, customer_name: "Aarav", payment_method: "UPI" },
            { id: 2, customer_name: "Ananya", payment_method: "CARD" },
            { id: 3, customer_name: "Rohan", payment_method: "UPI" },
            { id: 5, customer_name: "Karthik", payment_method: "CARD" },
            { id: 6, customer_name: "Divya", payment_method: "UPI" }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l2.id,
      dataset_id: ordersDs.id,
      title: "10. Filter a Range with BETWEEN",
      slug: "beg-10-where-amount-between-200-1000",
      question: "Select `id`, `customer_name`, and `amount` where `amount` is between `200` and `1000` (inclusive).",
      instructions: "Use `WHERE amount BETWEEN 200 AND 1000`.",
      starter_sql: "SELECT id, customer_name, amount\nFROM orders\nWHERE amount ;",
      hints: ["`BETWEEN` includes both `200` and `1000`."],
      solution_sql:
        "SELECT id, customer_name, amount FROM orders WHERE amount BETWEEN 200 AND 1000;",
      explanation: "Returns amounts `450`, `200`, `800`, and `1000`.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 4,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { id: 1, customer_name: "Aarav", amount: 450 },
            { id: 3, customer_name: "Rohan", amount: 200 },
            { id: 4, customer_name: "Meera", amount: 800 },
            { id: 5, customer_name: "Karthik", amount: 1000 }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l2.id,
      dataset_id: ordersDs.id,
      title: "11. Check Missing Values with IS NULL",
      slug: "beg-11-where-delivered-at-is-null",
      question: "Find the `id` and `customer_name` of orders where `delivered_at` is `NULL`.",
      instructions: "Use `WHERE delivered_at IS NULL`.",
      starter_sql: "SELECT id, customer_name\nFROM orders\nWHERE delivered_at ;",
      hints: ["Always use `IS NULL`, never `= NULL`."],
      solution_sql:
        "SELECT id, customer_name FROM orders WHERE delivered_at IS NULL;",
      explanation: "Finds `Rohan` and `Karthik`, whose `delivered_at` values are `NULL`.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 5,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { id: 3, customer_name: "Rohan" },
            { id: 5, customer_name: "Karthik" }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },

    // --- LESSON 3 (12 to 16) ---
    {
      lesson_id: l3.id,
      dataset_id: booksDs.id,
      title: "12. Match Either Condition with OR",
      slug: "beg-12-where-or-genre-or-price",
      question: "Select `title` and `genre` from `books` where `genre = 'Productivity'` OR `price < 250`.",
      instructions: "Use `OR` so a row matches if either condition is true.",
      starter_sql: "SELECT title, genre\nFROM books\nWHERE ;",
      hints: ["Write `genre = 'Productivity' OR price < 250`."],
      solution_sql:
        "SELECT title, genre FROM books WHERE genre = 'Productivity' OR price < 250;",
      explanation: "Matches `Pocket Stories` (`price < 250`) and `Deep Focus Guide` (`genre = 'Productivity'`).",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 1,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { title: "Pocket Stories", genre: "Fiction" },
            { title: "Deep Focus Guide", genre: "Productivity" }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l3.id,
      dataset_id: booksDs.id,
      title: "13. Sort High to Low with ORDER BY DESC",
      slug: "beg-13-order-by-price-desc",
      question: "Select `title` and `price` from `books` ordered from highest to lowest `price`.",
      instructions: "Use `ORDER BY price DESC`.",
      starter_sql: "SELECT title, price\nFROM books\n;",
      hints: ["`DESC` sorts largest values first."],
      solution_sql: "SELECT title, price FROM books ORDER BY price DESC;",
      explanation: "Starts at `950` (`Modern SQL Recipes`) and ends at `180` (`Pocket Stories`).",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 2,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { title: "Modern SQL Recipes", price: 950 },
            { title: "Clean Code Habits", price: 799 },
            { title: "SQL From Scratch", price: 499 },
            { title: "Deep Focus Guide", price: 399 },
            { title: "Midnight in Hyderabad", price: 299 },
            { title: "Pocket Stories", price: 180 }
          ],
          is_hidden: false,
          order_sensitive: true,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l3.id,
      dataset_id: booksDs.id,
      title: "14. Sort Low to High with ORDER BY ASC",
      slug: "beg-14-order-by-price-asc",
      question: "Select `title` and `price` from `books` ordered from lowest to highest `price`.",
      instructions: "Use `ORDER BY price ASC`.",
      starter_sql: "SELECT title, price\nFROM books\n;",
      hints: ["`ASC` sorts smallest values first."],
      solution_sql: "SELECT title, price FROM books ORDER BY price ASC;",
      explanation: "Starts at `180` (`Pocket Stories`) and ends at `950` (`Modern SQL Recipes`).",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 3,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { title: "Pocket Stories", price: 180 },
            { title: "Midnight in Hyderabad", price: 299 },
            { title: "Deep Focus Guide", price: 399 },
            { title: "SQL From Scratch", price: 499 },
            { title: "Clean Code Habits", price: 799 },
            { title: "Modern SQL Recipes", price: 950 }
          ],
          is_hidden: false,
          order_sensitive: true,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l3.id,
      dataset_id: booksDs.id,
      title: "15. Get Top 3 Rows with ORDER BY and LIMIT",
      slug: "beg-15-top-3-expensive-books-limit",
      question: "Select `title` and `price` of the 3 most expensive books.",
      instructions: "Sort with `ORDER BY price DESC` and add `LIMIT 3`.",
      starter_sql: "SELECT title, price\nFROM books\nORDER BY price DESC\n;",
      hints: ["Put `LIMIT 3` at the end of the query."],
      solution_sql: "SELECT title, price FROM books ORDER BY price DESC LIMIT 3;",
      explanation: "Returns the top 3 highest-priced books.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 4,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { title: "Modern SQL Recipes", price: 950 },
            { title: "Clean Code Habits", price: 799 },
            { title: "SQL From Scratch", price: 499 }
          ],
          is_hidden: false,
          order_sensitive: true,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l3.id,
      dataset_id: booksDs.id,
      title: "16. Search Text with LIKE and %",
      slug: "beg-16-like-wildcard-sql",
      question: "Find the `id` and `title` of books whose `title` contains `'SQL'`.",
      instructions: "Use `WHERE title LIKE '%SQL%'`.",
      starter_sql: "SELECT id, title\nFROM books\nWHERE title ;",
      hints: ["`%` matches any characters before or after `'SQL'`."],
      solution_sql: "SELECT id, title FROM books WHERE title LIKE '%SQL%';",
      explanation: "Matches `SQL From Scratch` and `Modern SQL Recipes`.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 5,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { id: 1, title: "SQL From Scratch" },
            { id: 6, title: "Modern SQL Recipes" }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },

    // --- LESSON 4 (17 to 22) ---
    {
      lesson_id: l4.id,
      dataset_id: salesDs.id,
      title: "17. Rename Columns with AS",
      slug: "beg-17-column-aliases-as",
      question: "Select `product_name` as `item_name` and `total_amount` as `amount_inr` from `sales`.",
      instructions: "Use `AS` after each column name.",
      starter_sql: "SELECT product_name AS , total_amount AS \nFROM sales;",
      hints: ["Write `product_name AS item_name, total_amount AS amount_inr`."],
      solution_sql:
        "SELECT product_name AS item_name, total_amount AS amount_inr FROM sales;",
      explanation: "Renames the output columns to `item_name` and `amount_inr`.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 1,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { item_name: "USB Hub", amount_inr: 1000 },
            { item_name: "Wireless Mouse", amount_inr: 500 },
            { item_name: "Spiral Notebook", amount_inr: 600 },
            { item_name: "Ballpoint Pens", amount_inr: 400 },
            { item_name: "Desk Organizer", amount_inr: 900 },
            { item_name: "LED Bulb", amount_inr: 600 }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l4.id,
      dataset_id: salesDs.id,
      title: "18. Filter Existing Values with IS NOT NULL",
      slug: "beg-18-where-note-is-not-null",
      question: "Select `id`, `product_name`, and `note` where `note` is NOT `NULL`.",
      instructions: "Use `WHERE note IS NOT NULL`.",
      starter_sql: "SELECT id, product_name, note\nFROM sales\nWHERE note ;",
      hints: ["Write `IS NOT NULL` after `note`."],
      solution_sql:
        "SELECT id, product_name, note FROM sales WHERE note IS NOT NULL;",
      explanation: "Returns only the 3 rows that have a non-null `note`.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 2,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { id: 1, product_name: "USB Hub", note: "Express order" },
            { id: 3, product_name: "Spiral Notebook", note: "Bulk pack" },
            { id: 5, product_name: "Desk Organizer", note: "Gift wrap" }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l4.id,
      dataset_id: salesDs.id,
      title: "19. Count Rows with COUNT(*)",
      slug: "beg-19-count-all-sales",
      question: "Count total rows in `sales` and return the result as `total_sales`.",
      instructions: "Use `SELECT COUNT(*) AS total_sales FROM sales;`.",
      starter_sql: "SELECT  AS total_sales\nFROM sales;",
      hints: ["`COUNT(*)` counts all 6 rows in `sales`."],
      solution_sql: "SELECT COUNT(*) AS total_sales FROM sales;",
      explanation: "There are `6` rows in `sales`.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 3,
      testCases: [
        {
          input_sql: null,
          expected_output: [{ total_sales: 6 }],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l4.id,
      dataset_id: salesDs.id,
      title: "20. Add Values with SUM()",
      slug: "beg-20-sum-total-amount",
      question: "Calculate the total of `total_amount` in `sales` as `total_revenue`.",
      instructions: "Use `SUM(total_amount) AS total_revenue`.",
      starter_sql: "SELECT  AS total_revenue\nFROM sales;",
      hints: ["1000 + 500 + 600 + 400 + 900 + 600 = 4000."],
      solution_sql: "SELECT SUM(total_amount) AS total_revenue FROM sales;",
      explanation: "`SUM(total_amount)` adds all 6 amounts to `4000`.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 4,
      testCases: [
        {
          input_sql: null,
          expected_output: [{ total_revenue: 4000 }],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    },
    {
      lesson_id: l4.id,
      dataset_id: salesDs.id,
      title: "21. Calculate Average with AVG()",
      slug: "beg-21-avg-quantity",
      question: "Find the average `quantity` in `sales` as `avg_quantity`.",
      instructions: "Use `AVG(quantity) AS avg_quantity`.",
      starter_sql: "SELECT  AS avg_quantity\nFROM sales;",
      hints: ["Sum of quantities is 24 across 6 rows, so average is `4`."],
      solution_sql: "SELECT AVG(quantity) AS avg_quantity FROM sales;",
      explanation: "`AVG(quantity)` computes the average quantity (`4`).",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 5,
      testCases: [
        {
          input_sql: null,
          expected_output: [{ avg_quantity: "3.8333333333333333" }],
          is_hidden: false,
          order_sensitive: false,
          tolerant: true,
          position: 1
        }
      ]
    },
    {
      lesson_id: l4.id,
      dataset_id: salesDs.id,
      title: "22. Group Rows with GROUP BY and COUNT(*)",
      slug: "beg-22-group-by-department-count",
      question: "Select `department` and count how many rows each department has as `sale_count`.",
      instructions: "Use `SELECT department, COUNT(*) AS sale_count FROM sales GROUP BY department;`.",
      starter_sql: "SELECT department, COUNT(*) AS sale_count\nFROM sales\n;",
      hints: ["Add `GROUP BY department` after `FROM sales`."],
      solution_sql:
        "SELECT department, COUNT(*) AS sale_count FROM sales GROUP BY department;",
      explanation: "Groups rows by `department` and counts 2 rows per department.",
      exercise_type: "QUERY",
      difficulty: "EASY",
      status: "PUBLISHED",
      position: 6,
      testCases: [
        {
          input_sql: null,
          expected_output: [
            { department: "Electronics", sale_count: 2 },
            { department: "Stationery", sale_count: 2 },
            { department: "Home", sale_count: 2 }
          ],
          is_hidden: false,
          order_sensitive: false,
          tolerant: false,
          position: 1
        }
      ]
    }
  ];

  for (const item of allExercises) {
    const { testCases, ...exerciseData } = item;

    const [existing] = await db
      .select()
      .from(exercises)
      .where(eq(exercises.slug, exerciseData.slug));

    const exerciseId = existing
      ? (
          await db
            .update(exercises)
            .set(exerciseData)
            .where(eq(exercises.id, existing.id))
            .returning({ id: exercises.id })
        )[0]?.id
      : (
          await db
            .insert(exercises)
            .values(exerciseData)
            .returning({ id: exercises.id })
        )[0]?.id;

    if (!exerciseId) {
      throw new Error(`Failed to seed exercise: ${exerciseData.slug}`);
    }

    for (const testCase of testCases) {
      const testCaseValues = {
        exercise_id: exerciseId,
        input_sql: testCase.input_sql,
        expected_output: testCase.expected_output,
        expected_schema_state: null,
        expected_data_state: null,
        expected_error: null,
        is_hidden: testCase.is_hidden,
        order_sensitive: testCase.order_sensitive,
        tolerant: testCase.tolerant,
        position: testCase.position
      };
      const [existingTestCase] = await db
        .select({ id: exerciseTestCases.id })
        .from(exerciseTestCases)
        .where(and(
          eq(exerciseTestCases.exercise_id, exerciseId),
          eq(exerciseTestCases.position, testCase.position)
        ));

      if (existingTestCase) {
        await db.update(exerciseTestCases).set(testCaseValues)
          .where(eq(exerciseTestCases.id, existingTestCase.id));
      } else {
        await db.insert(exerciseTestCases).values(testCaseValues);
      }
    }
  }

  console.log("Seeded 22 beginner SQL exercises successfully.");
}
