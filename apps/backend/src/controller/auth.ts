import { createHmac } from "node:crypto";
import type { Request, Response } from "express";
import { db, eq, user } from "db";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createJwt(payload: { sub: number; email: string; role: string }): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters");
  }

  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const unsignedToken = `${header}.${body}`;
  const signature = createHmac("sha256", secret).update(unsignedToken).digest("base64url");
  return `${unsignedToken}.${signature}`;
}

// POST /auth/login { email }
export const loginWithEmail = async (req: Request, res: Response): Promise<void> => {
  const { email } = req.body ?? {};
  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    res.status(400).json({ success: false, message: "A valid email address is required" });
    return;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    res.status(503).json({ success: false, message: "Login is not configured" });
    return;
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const [account] = await db.select().from(user).where(eq(user.email, normalizedEmail));
    if (!account) {
      res.status(404).json({ success: false, message: "No account exists for this email. Create an account first." });
      return;
    }

    const token = createJwt({ sub: account.id, email: account.email, role: account.role });
    res.status(200).json({
      success: true,
      message: "Logged in successfully",
      token,
      user: { id: account.id, name: account.name, email: account.email, role: account.role }
    });
  } catch (error) {
    console.error("Failed to log in with email:", error);
    res.status(500).json({ success: false, message: "Failed to log in" });
  }
};
