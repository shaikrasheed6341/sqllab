import { db, sqlCheatSheets } from "db";
import redis from "../config/redis.js";
import type { Request, Response } from "express";

export async function getCheatSheets(req: Request, res: Response) {
    try {
        // 1. Check Redis cache
        const cachedCheatSheets = await redis.get("cheatSheets");

        if (cachedCheatSheets) {
            // console.log("Fetching from Redis");

            return res.status(200).json(
                JSON.parse(cachedCheatSheets)
            );
        }

        // 2. Fetch all records from PostgreSQL
        const cheatSheets = await db
            .select()
            .from(sqlCheatSheets);

        // console.log("Fetching from PostgreSQL");
        // console.log(cheatSheets);

        // 3. Store data in Redis
        await redis.set(
            "cheatSheets",
            JSON.stringify(cheatSheets),
            "EX",
            60 * 60 * 24
        );

        // 4. Return JSON response
        return res.status(200).json(cheatSheets);

    } catch (error) {
        // console.error("Error fetching cheat sheets:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
}