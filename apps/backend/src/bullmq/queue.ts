import { Queue } from "bullmq";
import dotenv from "dotenv";
import type{Request,Response } from "express";  
import redis from "../config/redis.js";
dotenv.config();


export const submissionQueue = new Queue("sudmissionqueue", {
    connection: redis,
});
 async function checkQueue(req:Request,res:Response) {
    const waiting = await submissionQueue.getWaiting();
    const active = await submissionQueue.getActive();
    const completed = await submissionQueue.getCompleted();
    const failed = await submissionQueue.getFailed();

    console.log("WAITING JOBS:", waiting.map(job => ({
        id: job.id,
        name: job.name,
        data: job.data,
    })));

    console.log("ACTIVE JOBS:", active.length);
    console.log("COMPLETED JOBS:", completed.length);
    console.log("FAILED JOBS:", failed.length);
  return res.json({
    waiting: waiting.length,
    active: active.length,
    completed: completed.length,
    failed: failed.length,
  })
    // await submissionQueue.close();
}



export { checkQueue };