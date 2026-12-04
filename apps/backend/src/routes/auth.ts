import { Router } from "express";
import { loginWithEmail } from "../controller/auth.js";

const router = Router();

router.post("/login", loginWithEmail);

export default router;
