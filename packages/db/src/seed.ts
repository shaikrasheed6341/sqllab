import { db, pool, closeDb } from "./db.js";
import { user } from "./schema/user.js";
import { datasets } from "./schema/datasets.js";
import { lessons } from "./schema/lesson.js";
import { exercises } from "./schema/exercises.js";
import { eq, or, and } from "drizzle-orm";

async function seed() {
  console.log("🌱 Starting SQLLab database seed...\n");

  try {
    // 1. Seed Users
    console.log("👤 Seeding users...");
    const sampleUsers = [
      {
        name: "Admin Instructor",
        email: "admin@sqllab.dev",
        role: "ADMIN" as const,
      },
      {
        name: "Alice Student",
        email: "alice@sqllab.dev",
        role: "STUDENT" as const,
      },
      {
        name: "Bob Beginner",
        email: "bob@sqllab.dev",
        role: "STUDENT" as const,
      },
    ];

    const seededUsers = [];
    for (const u of sampleUsers) {
      const [existing] = await db.select().from(user).where(eq(user.email, u.email));
      if (!existing) {
        const [created] = await db.insert(user).values(u).returning();
        seededUsers.push(created);
        console.log(`   + Created user: ${u.email} (${u.role})`);
      } else {
        seededUsers.push(existing);
        console.log(`   = User already exists: ${u.email}`);
      }
    }

    // 2. Seed Datasets (and run seed_sql to create real beginner practice tables)
    console.log("\n📊 Seeding datasets & practice tables...");
    const sampleDatasets = [
      {
        name: "Company Employees",
        description: "A beginner-friendly dataset containing employee names, departments, salaries, and hire dates.",
        seed_sql: `
DROP TABLE IF EXISTS employees CASCADE;
CREATE TABLE employees (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  department VARCHAR(50) NOT NULL,
  salary INT NOT NULL,
  hire_date DATE NOT NULL
);

INSERT INTO employees (name, department, salary, hire_date) VALUES
('John Doe', 'Engineering', 85000, '2021-03-15'),
('Jane Smith', 'Engineering', 95000, '2020-06-01'),
('Michael Brown', 'Marketing', 62000, '2019-11-20'),
('Emily Davis', 'Marketing', 58000, '2022-01-10'),
('David Wilson', 'HR', 55000, '2018-04-23'),
('Sarah Johnson', 'HR', 60000, '2020-09-12'),
('Robert Taylor', 'Sales', 72000, '2021-08-30'),
('Olivia Martinez', 'Sales', 68000, '2022-05-14');
        `.trim(),
      },
      {
        name: "Store Products",
        description: "An e-commerce catalog dataset with product categories, prices, and available stock.",
        seed_sql: `
DROP TABLE IF EXISTS products CASCADE;
CREATE TABLE products (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  category VARCHAR(50) NOT NULL,
  price NUMERIC(10, 2) NOT NULL,
  stock_quantity INT NOT NULL
);

INSERT INTO products (name, category, price, stock_quantity) VALUES
('Wireless Mouse', 'Electronics', 29.99, 150),
('Mechanical Keyboard', 'Electronics', 89.99, 75),
('USB-C Cable', 'Electronics', 12.99, 300),
('Coffee Mug', 'Kitchen', 14.99, 120),
('Stainless Steel Water Bottle', 'Kitchen', 24.99, 85),
('Desk Lamp', 'Office Supplies', 34.99, 45),
('Notebook & Pen Set', 'Office Supplies', 9.99, 200);
        `.trim(),
      },
      {
        name: "Customers and Orders",
        description: "Relational tables for practicing SQL JOIN operations between customers and order records.",
        seed_sql: `
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS customers CASCADE;

CREATE TABLE customers (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  country VARCHAR(50) NOT NULL
);

CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  customer_id INT REFERENCES customers(id),
  order_date DATE NOT NULL,
  total_amount NUMERIC(10, 2) NOT NULL
);

INSERT INTO customers (full_name, country) VALUES
('Alice Walker', 'USA'),
('Bruno Silva', 'Brazil'),
('Chloe Dupont', 'France'),
('Daiki Sato', 'Japan');

INSERT INTO orders (customer_id, order_date, total_amount) VALUES
(1, '2023-01-15', 120.50),
(1, '2023-02-20', 85.00),
(2, '2023-03-05', 310.20),
(3, '2023-04-12', 45.90);
        `.trim(),
      },
    ];

    const seededDatasets: Record<string, string> = {};
    for (const d of sampleDatasets) {
      // Execute the SQL so the practice tables exist in Postgres for the user to query
      await pool.query(d.seed_sql);

      const [existing] = await db.select().from(datasets).where(eq(datasets.name, d.name));
      if (!existing) {
        const [created] = await db
          .insert(datasets)
          .values({
            name: d.name,
            description: d.description,
            seed_sql: d.seed_sql,
          })
          .returning();
        if (created) {
          seededDatasets[d.name] = created.id;
        }
        console.log(`   + Created dataset & practice table: "${d.name}"`);
      } else {
        // Update seed_sql in case it changed
        await db.update(datasets).set({ seed_sql: d.seed_sql, description: d.description }).where(eq(datasets.id, existing.id));
        seededDatasets[d.name] = existing.id;
        console.log(`   = Updated dataset & refreshed practice table: "${d.name}"`);
      }
    }

    // 3. Seed Lessons
    console.log("\n📚 Seeding lessons...");
    const sampleLessons = [
      {
        title: "Lesson 1: Introduction to SELECT",
        slug: "intro-to-select",
        description: "Learn how to use SELECT to fetch columns and rows from a database table.",
        difficulty: "EASY" as const,
        status: "PUBLISHED",
        position: 1,
      },
      {
        title: "Lesson 2: Filtering Data with WHERE",
        slug: "filtering-with-where",
        description: "Filter query results to match exact conditions using equality and comparison operators.",
        difficulty: "EASY" as const,
        status: "PUBLISHED",
        position: 2,
      },
      {
        title: "Lesson 3: Sorting Results with ORDER BY",
        slug: "sorting-with-order-by",
        description: "Organize output in ascending (ASC) and descending (DESC) order by one or more columns.",
        difficulty: "EASY" as const,
        status: "PUBLISHED",
        position: 3,
      },
      {
        title: "Lesson 4: Aggregations: COUNT, SUM, and AVG",
        slug: "sql-aggregations",
        description: "Calculate summary statistics across rows using SQL aggregate functions and GROUP BY.",
        difficulty: "MEDIUM" as const,
        status: "PUBLISHED",
        position: 4,
      },
      {
        title: "Lesson 5: Joining Tables with INNER JOIN",
        slug: "joining-tables-with-inner-join",
        description: "Combine data from related tables using primary and foreign keys.",
        difficulty: "MEDIUM" as const,
        status: "PUBLISHED",
        position: 5,
      },
    ];

    const seededLessons: Record<string, number> = {};
    for (const l of sampleLessons) {
      const [existing] = await db
        .select()
        .from(lessons)
        .where(or(eq(lessons.title, l.title), eq(lessons.slug, l.slug)));

      if (!existing) {
        const [created] = await db.insert(lessons).values(l).returning();
        if (created) {
          seededLessons[l.slug] = created.id;
        }
        console.log(`   + Created lesson: "${l.title}" [${l.difficulty}]`);
      } else {
        seededLessons[l.slug] = existing.id;
        console.log(`   = Lesson already exists: "${l.title}"`);
      }
    }

    // 4. Seed Exercises (tailored for beginners to see sample data and practice)
    console.log("\n✏️  Seeding beginner exercises...");
    const empDatasetId = seededDatasets["Company Employees"]!;
    const prodDatasetId = seededDatasets["Store Products"]!;
    const joinDatasetId = seededDatasets["Customers and Orders"]!;

    const sampleExercises = [
      // Lesson 1 Exercises
      {
        lesson_id: seededLessons["intro-to-select"]!,
        dataset_id: empDatasetId,
        question: "Select all columns and all records from the `employees` table to inspect the available data.",
        expected_output: [
          { id: 1, name: "John Doe", department: "Engineering", salary: 85000, hire_date: "2021-03-15" },
          { id: 2, name: "Jane Smith", department: "Engineering", salary: 95000, hire_date: "2020-06-01" },
          { id: 3, name: "Michael Brown", department: "Marketing", salary: 62000, hire_date: "2019-11-20" },
          { id: 4, name: "Emily Davis", department: "Marketing", salary: 58000, hire_date: "2022-01-10" },
          { id: 5, name: "David Wilson", department: "HR", salary: 55000, hire_date: "2018-04-23" },
          { id: 6, name: "Sarah Johnson", department: "HR", salary: 60000, hire_date: "2020-09-12" },
          { id: 7, name: "Robert Taylor", department: "Sales", salary: 72000, hire_date: "2021-08-30" },
          { id: 8, name: "Olivia Martinez", department: "Sales", salary: 68000, hire_date: "2022-05-14" },
        ],
        position: 1,
      },
      {
        lesson_id: seededLessons["intro-to-select"]!,
        dataset_id: empDatasetId,
        question: "Retrieve only the `name` and `department` of all employees.",
        expected_output: [
          { name: "John Doe", department: "Engineering" },
          { name: "Jane Smith", department: "Engineering" },
          { name: "Michael Brown", department: "Marketing" },
          { name: "Emily Davis", department: "Marketing" },
          { name: "David Wilson", department: "HR" },
          { name: "Sarah Johnson", department: "HR" },
          { name: "Robert Taylor", department: "Sales" },
          { name: "Olivia Martinez", department: "Sales" },
        ],
        position: 2,
      },

      // Lesson 2 Exercises
      {
        lesson_id: seededLessons["filtering-with-where"]!,
        dataset_id: empDatasetId,
        question: "Find all employees who work in the 'Engineering' department. Select all columns.",
        expected_output: [
          { id: 1, name: "John Doe", department: "Engineering", salary: 85000, hire_date: "2021-03-15" },
          { id: 2, name: "Jane Smith", department: "Engineering", salary: 95000, hire_date: "2020-06-01" },
        ],
        position: 1,
      },
      {
        lesson_id: seededLessons["filtering-with-where"]!,
        dataset_id: empDatasetId,
        question: "Find the name and salary of all employees earning more than $70,000.",
        expected_output: [
          { name: "John Doe", salary: 85000 },
          { name: "Jane Smith", salary: 95000 },
          { name: "Robert Taylor", salary: 72000 },
        ],
        position: 2,
      },

      // Lesson 3 Exercises
      {
        lesson_id: seededLessons["sorting-with-order-by"]!,
        dataset_id: prodDatasetId,
        question: "List all products ordered by `price` from highest to lowest (descending). Display `name` and `price`.",
        expected_output: [
          { name: "Mechanical Keyboard", price: "89.99" },
          { name: "Desk Lamp", price: "34.99" },
          { name: "Wireless Mouse", price: "29.99" },
          { name: "Stainless Steel Water Bottle", price: "24.99" },
          { name: "Coffee Mug", price: "14.99" },
          { name: "USB-C Cable", price: "12.99" },
          { name: "Notebook & Pen Set", price: "9.99" },
        ],
        position: 1,
      },
      {
        lesson_id: seededLessons["sorting-with-order-by"]!,
        dataset_id: empDatasetId,
        question: "List all employees ordered alphabetically by their `name` in ascending order. Display `name` and `department`.",
        expected_output: [
          { name: "David Wilson", department: "HR" },
          { name: "Emily Davis", department: "Marketing" },
          { name: "Jane Smith", department: "Engineering" },
          { name: "John Doe", department: "Engineering" },
          { name: "Michael Brown", department: "Marketing" },
          { name: "Olivia Martinez", department: "Sales" },
          { name: "Robert Taylor", department: "Sales" },
          { name: "Sarah Johnson", department: "HR" },
        ],
        position: 2,
      },

      // Lesson 4 Exercises
      {
        lesson_id: seededLessons["sql-aggregations"]!,
        dataset_id: empDatasetId,
        question: "Count the total number of employees in the `employees` table. Name the resulting column `total_employees`.",
        expected_output: [{ total_employees: 8 }],
        position: 1,
      },
      {
        lesson_id: seededLessons["sql-aggregations"]!,
        dataset_id: prodDatasetId,
        question: "Calculate the total inventory stock quantity across all products. Name the column `total_stock`.",
        expected_output: [{ total_stock: 975 }],
        position: 2,
      },

      // Lesson 5 Exercises
      {
        lesson_id: seededLessons["joining-tables-with-inner-join"]!,
        dataset_id: joinDatasetId,
        question: "Perform an INNER JOIN between `customers` and `orders` to retrieve each customer's `full_name`, `order_date`, and `total_amount`.",
        expected_output: [
          { full_name: "Alice Walker", order_date: "2023-01-15", total_amount: "120.50" },
          { full_name: "Alice Walker", order_date: "2023-02-20", total_amount: "85.00" },
          { full_name: "Bruno Silva", order_date: "2023-03-05", total_amount: "310.20" },
          { full_name: "Chloe Dupont", order_date: "2023-04-12", total_amount: "45.90" },
        ],
        position: 1,
      },
    ];

    for (const ex of sampleExercises) {
      const [existing] = await db
        .select()
        .from(exercises)
        .where(
          and(
            eq(exercises.lesson_id, ex.lesson_id),
            eq(exercises.position, ex.position)
          )
        );

      if (!existing) {
        await db.insert(exercises).values(ex);
        console.log(`   + Created exercise #${ex.position} for lesson ID ${ex.lesson_id}`);
      } else {
        await db
          .update(exercises)
          .set({
            question: ex.question,
            expected_output: ex.expected_output,
            dataset_id: ex.dataset_id,
          })
          .where(eq(exercises.id, existing.id));
        console.log(`   = Updated exercise #${ex.position} for lesson ID ${ex.lesson_id}`);
      }
    }

    console.log("\n🎉 Database seeded successfully! All tables, datasets, and beginner questions are ready.");
  } catch (error) {
    console.error("\n❌ Error during database seeding:", error);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

// Support conditional import or direct CLI execution
seed();
