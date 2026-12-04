import "dotenv/config";
import express from "express";
import userroute from "./routes/user.js";
import lessonroute from "./routes/lesson.js";
import exerciseroute from "./routes/exercise.js";
import sudmissionroute from "./routes/sudmission.js";
import queueroute from "./routes/queue.js";
import cheetsheetroute from "./routes/cheetsheet.js";
import authroute from "./routes/auth.js";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();

// CORS middleware
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

app.use(cors({origin:process.env.FRONTEND_URL}));

app.use(express.json());

app.use("/auth", authroute);

// User routes (support both singular and plural)
app.use("/user", userroute);
app.use("/users", userroute);

// Lesson routes (support both singular and plural)
app.use("/lesson", lessonroute);
app.use("/lessons", lessonroute);

// Exercise routes (support both singular and plural)
app.use("/exercise", exerciseroute);
app.use("/exercises", exerciseroute);

// Submission routes (support both correct spelling and user typo)
app.use("/submission", sudmissionroute);
app.use("/api/submissions", sudmissionroute);

app.use("/queue", queueroute);
app.use("/sheet", cheetsheetroute);


// Health check routes
app.get("/health", (req, res) => {
  res.json({ status: "ok", message: "Server is healthy" });
});
app.get("/helth", (req, res) => {
  res.json({ message: "the helth is good" });
});

// 404 handler for unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.url} not found`
  });
});

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  res.status(500).json({
    success: false,
    message: "Internal server error",
    error: err?.message || "Unknown error"
  });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

export default app;
