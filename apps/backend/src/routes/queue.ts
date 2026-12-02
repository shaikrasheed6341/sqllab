import { Router } from "express";
import { checkQueue } from "../bullmq/queue.js";

const router = Router();

router.get("/check", checkQueue);

export default router;
