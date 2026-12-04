import Router from "express";
import { getCheatSheets } from "../controller/chearsheet.js";

const router = Router();

router.get("/", getCheatSheets);

export default router;