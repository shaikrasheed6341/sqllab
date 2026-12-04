import fs from "fs";
import path from "path";
import vm from "vm";
import { fileURLToPath } from "url";
import { db, pool, closeDb } from "./db.js";
import { user } from "./schema/user.js";
import { datasets } from "./schema/datasets.js";
import { lessons } from "./schema/lesson.js";
import { exercises } from "./schema/exercises.js";
import { exerciseTestCases } from "./schema/exercise_test_cases.js";
import { eq, and, or } from "drizzle-orm";
import { seedBeginnerQuestions } from "./quationseed.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface RawQuestion {
  topic: string;
  title: string;
  prompt: string;
  hint: string;
  sol: string;
  order?: boolean;
  tolerant?: boolean;
  t100?: boolean;
}

const BANKING_TABLES = new Set([
  "customers",
  "accounts",
  "transactions",
  "payments",
  "clicks",
  "applications",
]);

const COMPANY_TABLES = new Set([
  "departments",
  "employees",
  "employees_archive",
  "products",
  "orders",
  "order_items",
  "salary_history",
  "logins",
  "bookings",
]);

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cleanPromptHtml(htmlPrompt: string): string {
  return htmlPrompt
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<code>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<em>([\s\S]*?)<\/em>/gi, "*$1*")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

function getTopicDifficulty(topic: string): "EASY" | "MEDIUM" | "HARD" {
  const easyTopics = new Set([
    "Basics and filtering",
    "Aggregates",
    "GROUP BY and HAVING",
    "CASE WHEN",
    "Dates",
  ]);
  const mediumTopics = new Set([
    "Joins",
    "Subqueries and CTEs",
    "Bonus drills (mixed difficulty)",
    "Top 100 - Joins and self-joins",
    "Top 100 - Anti-joins and missing data",
    "Top 100 - Aggregation and HAVING",
    "Top 100 - Conditional aggregation and pivots",
    "Top 100 - Dates and time",
    "Top 100 - Above-average and subqueries",
    "Top 100 - Duplicates and data quality",
  ]);

  if (easyTopics.has(topic)) return "EASY";
  if (mediumTopics.has(topic)) return "MEDIUM";
  return "HARD";
}

function replaceSqlFunction(
  sqlText: string,
  funcName: string,
  replacer: (args: string[]) => string
): string {
  const re = new RegExp(`\\b${funcName}\\s*\\(`, "gi");
  let out = "";
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = re.exec(sqlText)) !== null) {
    out += sqlText.slice(lastIdx, match.index);
    let i = re.lastIndex;
    let depth = 1;
    const args: string[] = [];
    let argStart = i;
    let inSingle = false;

    while (i < sqlText.length && depth > 0) {
      const ch = sqlText[i];
      if (ch === "'" && sqlText[i - 1] !== "\\") {
        inSingle = !inSingle;
      }
      if (!inSingle) {
        if (ch === "(") {
          depth++;
        } else if (ch === ")") {
          depth--;
          if (depth === 0) {
            args.push(sqlText.slice(argStart, i).trim());
            break;
          }
        } else if (ch === "," && depth === 1) {
          args.push(sqlText.slice(argStart, i).trim());
          argStart = i + 1;
        }
      }
      i++;
    }

    const processedArgs = args.map((arg) => toPostgresSql(arg));
    out += replacer(processedArgs);
    lastIdx = i + 1;
    re.lastIndex = lastIdx;
  }

  out += sqlText.slice(lastIdx);
  return out;
}

function toPostgresSql(sqlText: string): string {
  let q = sqlText;

  q = replaceSqlFunction(q, "DATE_ADD", ([d = "", interval = ""]) => {
    const m = interval.match(/INTERVAL\s+(\d+)\s+(DAY|MONTH|YEAR)S?/i);
    if (!m) return `DATE_ADD(${d}, ${interval})`;
    return `((${d})::date + INTERVAL '${m[1]} ${m[2]!.toLowerCase()}')::date`;
  });

  q = replaceSqlFunction(q, "DATE_SUB", ([d = "", interval = ""]) => {
    const m = interval.match(/INTERVAL\s+(\d+)\s+(DAY|MONTH|YEAR)S?/i);
    if (!m) return `DATE_SUB(${d}, ${interval})`;
    return `((${d})::date - INTERVAL '${m[1]} ${m[2]!.toLowerCase()}')::date`;
  });

  q = replaceSqlFunction(q, "DATE_FORMAT", ([d = "", fmt = "''"]) => {
    const pgFmt = fmt.replace(/%Y/g, "YYYY").replace(/%m/g, "MM").replace(/%d/g, "DD");
    return `TO_CHAR((${d})::date, ${pgFmt})`;
  });

  q = replaceSqlFunction(q, "DATEDIFF", ([a = "", b = ""]) => `((${a})::date - (${b})::date)`);
  q = replaceSqlFunction(q, "YEAR", ([d = ""]) => `EXTRACT(YEAR FROM (${d})::date)::int`);
  q = replaceSqlFunction(q, "MONTH", ([d = ""]) => `EXTRACT(MONTH FROM (${d})::date)::int`);
  q = replaceSqlFunction(q, "DAY", ([d = ""]) => `EXTRACT(DAY FROM (${d})::date)::int`);
  q = replaceSqlFunction(q, "QUARTER", ([d = ""]) => `EXTRACT(QUARTER FROM (${d})::date)::int`);
  q = replaceSqlFunction(q, "DAYNAME", ([d = ""]) => `TRIM(TO_CHAR((${d})::date, 'Day'))`);
  q = replaceSqlFunction(q, "GROUP_CONCAT", ([col = ""]) => `STRING_AGG(${col}, ',')`);
  q = replaceSqlFunction(q, "SUBSTR", (args) => {
    if (args.length === 2 && args[1] === "-1") {
      return `RIGHT(${args[0]}, 1)`;
    }
    return `SUBSTR(${args.join(", ")})`;
  });

  // PostgreSQL PERCENT_RANK() returns double precision; cast to numeric when inside ROUND(..., n)
  q = q.replace(
    /ROUND\s*\(\s*(PERCENT_RANK\s*\(\s*\)\s*OVER\s*\([^)]*\))\s*,/gi,
    "ROUND(($1)::numeric,"
  );

  return q;
}

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return String(val);
  return `'${String(val).replace(/'/g, "''")}'`;
}

function buildInsertSql(tableName: string, rows: unknown[][]): string {
  if (rows.length === 0) return "";
  const valueLines = rows.map((row) => `(${row.map(sqlLiteral).join(", ")})`);
  return `INSERT INTO ${tableName} VALUES\n${valueLines.join(",\n")};`;
}

function extractFromIndexHtml() {
  const htmlPath = path.resolve(__dirname, "index.html");
  const html = fs.readFileSync(htmlPath, "utf8");

  const seedStart = html.indexOf("function seedDatabase(SQL){");
  const seedEnd = html.indexOf("/* MySQL compatibility functions */");
  if (seedStart === -1 || seedEnd === -1) {
    throw new Error("Could not locate seedDatabase function in index.html");
  }
  const seedFnBody = `${html.slice(seedStart, seedEnd)}\n}`;

  const capturedDDL: string[] = [];
  const capturedRows: Record<string, unknown[][]> = {};

  const mockDb = {
    run(sqlText: string) {
      capturedDDL.push(sqlText);
    },
    prepare(sqlText: string) {
      const m = sqlText.match(/INSERT INTO (\w+)/);
      const tbl = m![1]!;
      capturedRows[tbl] = [];
      return {
        run(row: unknown[]) {
          capturedRows[tbl]!.push(row);
        },
        free() {},
      };
    },
  };

  const sandbox = {
    SQL: {
      Database: function () {
        return mockDb;
      },
    },
  };
  vm.runInNewContext(`let db;\n${seedFnBody}\nseedDatabase(SQL);`, sandbox);

  const qMatch = html.match(/const QUESTIONS=\[([\s\S]*?)\n\];/);
  if (!qMatch) {
    throw new Error("Could not locate QUESTIONS array in index.html");
  }
  const questions = vm.runInNewContext(`[${qMatch[1]}]`) as RawQuestion[];

  // Convert SQLite DDL to PostgreSQL DDL
  const pgCreateStatements = capturedDDL
    .join("\n")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((stmt) =>
      stmt
        .replace(/(\w+_date|hire_date|start_date|end_date)\s+TEXT/gi, "$1 DATE")
        .replace(/\bREAL\b/gi, "NUMERIC(12, 2)")
    );

  const tableCreateMap: Record<string, string> = {};
  for (const stmt of pgCreateStatements) {
    const m = stmt.match(/CREATE TABLE\s+(\w+)/i);
    if (m) {
      tableCreateMap[m[1]!] = `${stmt};`;
    }
  }

  return { tableCreateMap, capturedRows, questions };
}

function buildDatasetSql(
  tableNames: string[],
  tableCreateMap: Record<string, string>,
  capturedRows: Record<string, unknown[][]>
): string {
  const parts: string[] = [];
  for (const tbl of tableNames) {
    parts.push(`DROP TABLE IF EXISTS ${tbl} CASCADE;`);
    if (tableCreateMap[tbl]) {
      parts.push(tableCreateMap[tbl]!);
    }
    if (capturedRows[tbl]) {
      parts.push(buildInsertSql(tbl, capturedRows[tbl]!));
    }
  }
  return parts.join("\n\n");
}

function detectDatasetName(pgSql: string): string {
  const lower = pgSql.toLowerCase();
  const usesBanking = [...BANKING_TABLES].some((t) => new RegExp(`\\b${t}\\b`).test(lower));
  const usesCompany = [...COMPANY_TABLES].some((t) => new RegExp(`\\b${t}\\b`).test(lower));

  if (usesBanking && usesCompany) {
    return "SQL Practice Lab (Full Schema)";
  }
  if (usesBanking) {
    return "Banking & Payments";
  }
  if (usesCompany) {
    return "Company & E-Commerce";
  }
  return "SQL Practice Lab (Full Schema)";
}

async function seed() {
  console.log("🌱 Starting SQLLab full database seed from index.html...\n");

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

    for (const u of sampleUsers) {
      const [existing] = await db.select().from(user).where(eq(user.email, u.email));
      if (!existing) {
        await db.insert(user).values(u);
        console.log(`   + Created user: ${u.email} (${u.role})`);
      } else {
        console.log(`   = User already exists: ${u.email}`);
      }
    }

    // 2. Extract practice tables and questions from index.html
    console.log("\n📦 Extracting tables and 156 questions from index.html...");
    const { tableCreateMap, capturedRows, questions } = extractFromIndexHtml();
    const allTableNames = Object.keys(capturedRows);
    console.log(`   Found ${allTableNames.length} practice tables and ${questions.length} questions.`);

    const bankingTableList = allTableNames.filter((t) => BANKING_TABLES.has(t));
    const companyTableList = allTableNames.filter((t) => COMPANY_TABLES.has(t));

    // Seed practice tables directly into Postgres cleanly
    console.log("\n🗄️  Creating and populating practice tables in PostgreSQL...");
    const fullSeedSql = buildDatasetSql(allTableNames, tableCreateMap, capturedRows);
    await pool.query(fullSeedSql);
    for (const tbl of allTableNames) {
      console.log(`   + Seeded table "${tbl}" (${capturedRows[tbl]!.length} rows)`);
    }

    // 3. Seed Datasets metadata
    console.log("\n📊 Seeding datasets metadata...");
    const datasetConfigs = [
      {
        name: "Banking & Payments",
        description:
          "Customer banking dataset with customers, accounts, transactions, payments, clicks, and applications.",
        seed_sql: buildDatasetSql(bankingTableList, tableCreateMap, capturedRows),
      },
      {
        name: "Company & E-Commerce",
        description:
          "Company and e-commerce dataset with departments, employees, employees_archive, products, orders, order_items, salary_history, logins, and bookings.",
        seed_sql: buildDatasetSql(companyTableList, tableCreateMap, capturedRows),
      },
      {
        name: "SQL Practice Lab (Full Schema)",
        description:
          "Complete 15-table SQL Practice Lab database combining Banking & Payments and Company & E-Commerce schemas.",
        seed_sql: fullSeedSql,
      },
    ];

    const seededDatasets: Record<string, string> = {};
    for (const d of datasetConfigs) {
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
        console.log(`   + Created dataset: "${d.name}"`);
      } else {
        await db
          .update(datasets)
          .set({ seed_sql: d.seed_sql, description: d.description })
          .where(eq(datasets.id, existing.id));
        seededDatasets[d.name] = existing.id;
        console.log(`   = Updated dataset: "${d.name}"`);
      }
    }

    // 4. Seed Lessons (unique topics in order of appearance)
    console.log("\n📚 Seeding lessons from question topics...");
    const uniqueTopics: string[] = [];
    for (const q of questions) {
      if (!uniqueTopics.includes(q.topic)) {
        uniqueTopics.push(q.topic);
      }
    }

    const seededLessons: Record<string, number> = {};
    for (let i = 0; i < uniqueTopics.length; i++) {
      const topicTitle = uniqueTopics[i]!;
      const topicSlug = slugify(topicTitle);
      const difficulty = getTopicDifficulty(topicTitle);
      const countInTopic = questions.filter((q) => q.topic === topicTitle).length;
      const description = `Practice ${countInTopic} curated SQL interview problems covering ${topicTitle}.`;

      const [existing] = await db
        .select()
        .from(lessons)
        .where(or(eq(lessons.slug, topicSlug), eq(lessons.title, topicTitle)));

      if (!existing) {
        const [created] = await db
          .insert(lessons)
          .values({
            title: topicTitle,
            slug: topicSlug,
            description,
            difficulty,
            status: "PUBLISHED",
            position: i + 1,
          })
          .returning();
        if (created) {
          seededLessons[topicTitle] = created.id;
        }
        console.log(`   + Created lesson #${i + 1}: "${topicTitle}" [${difficulty}]`);
      } else {
        await db
          .update(lessons)
          .set({
            title: topicTitle,
            slug: topicSlug,
            description,
            difficulty,
            status: "PUBLISHED",
            position: i + 1,
            updated_at: new Date(),
          })
          .where(eq(lessons.id, existing.id));
        seededLessons[topicTitle] = existing.id;
        console.log(`   = Updated lesson #${i + 1}: "${topicTitle}"`);
      }
    }

    // 5. Seed all 156 Exercises & Test Cases
    console.log("\n✏️  Seeding 156 exercises and computing expected outputs...");
    const topicPositionCounter: Record<string, number> = {};
    let createdCount = 0;
    let updatedCount = 0;

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i]!;
      const lessonId = seededLessons[q.topic]!;
      topicPositionCounter[q.topic] = (topicPositionCounter[q.topic] || 0) + 1;
      const positionInLesson = topicPositionCounter[q.topic]!;

      const pgSolutionSql = toPostgresSql(q.sol);
      const datasetName = detectDatasetName(pgSolutionSql);
      const datasetId = seededDatasets[datasetName]!;
      const exerciseSlug = slugify(q.title);
      const cleanQuestion = cleanPromptHtml(q.prompt);
      const difficulty = getTopicDifficulty(q.topic);
      const explanation = q.hint
        ? `${q.hint} Solution approach for ${q.topic}: review the SELECT columns, joins/filters, and ordering requirements.`
        : `Practice exercise for ${q.topic}.`;

      // Compute expected_output directly from PostgreSQL
      const result = await pool.query(pgSolutionSql);
      const expectedOutput = result.rows;

      const [existingEx] = await db
        .select()
        .from(exercises)
        .where(eq(exercises.slug, exerciseSlug));

      let exerciseId: number;
      if (!existingEx) {
        const [createdEx] = await db
          .insert(exercises)
          .values({
            lesson_id: lessonId,
            dataset_id: datasetId,
            title: q.title,
            slug: exerciseSlug,
            question: cleanQuestion,
            instructions: q.t100 ? "Top 100 SQL Interview Question" : null,
            starter_sql: null,
            hints: q.hint ? [q.hint] : [],
            solution_sql: pgSolutionSql,
            explanation,
            exercise_type: "QUERY",
            difficulty,
            status: "PUBLISHED",
            position: positionInLesson,
          })
          .returning();
        exerciseId = createdEx!.id;
        createdCount++;
      } else {
        await db
          .update(exercises)
          .set({
            lesson_id: lessonId,
            dataset_id: datasetId,
            title: q.title,
            question: cleanQuestion,
            instructions: q.t100 ? "Top 100 SQL Interview Question" : null,
            hints: q.hint ? [q.hint] : [],
            solution_sql: pgSolutionSql,
            explanation,
            exercise_type: "QUERY",
            difficulty,
            status: "PUBLISHED",
            position: positionInLesson,
            updated_at: new Date(),
          })
          .where(eq(exercises.id, existingEx.id));
        exerciseId = existingEx.id;
        updatedCount++;
      }

      // Upsert test case #1 for this exercise
      const [existingTc] = await db
        .select()
        .from(exerciseTestCases)
        .where(
          and(
            eq(exerciseTestCases.exercise_id, exerciseId),
            eq(exerciseTestCases.position, 1)
          )
        );

      if (!existingTc) {
        await db.insert(exerciseTestCases).values({
          exercise_id: exerciseId,
          input_sql: null,
          expected_output: expectedOutput,
          expected_schema_state: null,
          expected_data_state: null,
          expected_error: null,
          is_hidden: false,
          order_sensitive: Boolean(q.order),
          tolerant: Boolean(q.tolerant),
          position: 1,
        });
      } else {
        await db
          .update(exerciseTestCases)
          .set({
            expected_output: expectedOutput,
            order_sensitive: Boolean(q.order),
            tolerant: Boolean(q.tolerant),
          })
          .where(eq(exerciseTestCases.id, existingTc.id));
      }
    }

    console.log(
      `\n🎉 Database seeded successfully!\n` +
        `   - Practice tables: ${allTableNames.length}\n` +
        `   - Datasets: ${datasetConfigs.length}\n` +
        `   - Lessons: ${uniqueTopics.length}\n` +
        `   - Exercises: ${createdCount} created, ${updatedCount} updated (Total: ${questions.length})\n` +
        `   - Test cases: ${questions.length}`
    );

    console.log("\n🌱 Seeding beginner SQL questions...");
    await seedBeginnerQuestions();
  } catch (error) {
    console.error("\n❌ Error during database seeding:", error);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

seed();
