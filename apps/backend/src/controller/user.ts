import type { Request, Response } from "express";
import { db, user, eq, ilike, or, and, sql } from "db";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Legacy endpoint for backward compatibility
export const userdetails = (req: Request, res: Response): void => {
  res.status(200).json({ message: "userdetails" });
};

// GET /user or /users
export const getAllUsers = async (req: Request, res: Response): Promise<void> => {
  try {
    const { role, search, limit, offset } = req.query;

    const conditions = [];

    if (role && (role === "ADMIN" || role === "STUDENT")) {
      conditions.push(eq(user.role, role));
    }

    if (typeof search === "string" && search.trim() !== "") {
      const searchTerm = `%${search.trim()}%`;
      conditions.push(or(ilike(user.name, searchTerm), ilike(user.email, searchTerm)));
    }

    const queryLimit = limit ? Math.min(Math.max(1, Number(limit)), 100) : 50;
    const queryOffset = offset ? Math.max(0, Number(offset)) : 0;

    const query = db.select().from(user);
    if (conditions.length > 0) {
      query.where(and(...conditions));
    }

    const users = await query.limit(queryLimit).offset(queryOffset);

    res.status(200).json({
      success: true,
      count: users.length,
      data: users
    });
  } catch (error: any) {
    console.error("Error fetching users:", error);
    res.status(500).json({ success: false, message: "Failed to fetch users", error: error.message });
  }
};

// GET /user/:id or /users/:id
export const getUserById = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: "Invalid user ID. ID must be a positive integer." });
      return;
    }

    const [foundUser] = await db.select().from(user).where(eq(user.id, id));

    if (!foundUser) {
      res.status(404).json({ success: false, message: `User with ID ${id} not found` });
      return;
    }

    res.status(200).json({ success: true, data: foundUser });
  } catch (error: any) {
    console.error("Error fetching user:", error);
    res.status(500).json({ success: false, message: "Failed to fetch user", error: error.message });
  }
};

// POST /user or /users
export const createUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, email, role } = req.body;

    if (!name || typeof name !== "string" || name.trim() === "") {
      res.status(400).json({ success: false, message: "Name is required and must be a non-empty string" });
      return;
    }

    if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
      res.status(400).json({ success: false, message: "A valid email address is required" });
      return;
    }

    const trimmedRole = role ? String(role).toUpperCase() : "STUDENT";
    if (trimmedRole !== "ADMIN" && trimmedRole !== "STUDENT") {
      res.status(400).json({ success: false, message: "Role must be either 'ADMIN' or 'STUDENT'" });
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    const [existing] = await db.select().from(user).where(eq(user.email, trimmedEmail));
    if (existing) {
      res.status(409).json({ success: false, message: "A user with this email already exists" });
      return;
    }

    const [newUser] = await db
      .insert(user)
      .values({
        name: name.trim(),
        email: trimmedEmail,
        role: trimmedRole as "ADMIN" | "STUDENT"
      })
      .returning();

    res.status(201).json({
      success: true,
      message: "User created successfully",
      data: newUser
    });
  } catch (error: any) {
    console.error("Error creating user:", error);
    if (error.code === "23505") {
      res.status(409).json({ success: false, message: "A user with this email already exists" });
      return;
    }
    res.status(500).json({ success: false, message: "Failed to create user", error: error.message });
  }
};

// PUT /user/:id or PATCH /user/:id
export const updateUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: "Invalid user ID. ID must be a positive integer." });
      return;
    }

    const { name, email, role } = req.body;

    if (name === undefined && email === undefined && role === undefined) {
      res.status(400).json({
        success: false,
        message: "At least one field (name, email, role) must be provided for update"
      });
      return;
    }

    const [existingUser] = await db.select().from(user).where(eq(user.id, id));
    if (!existingUser) {
      res.status(404).json({ success: false, message: `User with ID ${id} not found` });
      return;
    }

    const updateData: Partial<typeof user.$inferInsert> = {
      updated_at: new Date()
    };

    if (name !== undefined) {
      if (typeof name !== "string" || name.trim() === "") {
        res.status(400).json({ success: false, message: "Name must be a non-empty string" });
        return;
      }
      updateData.name = name.trim();
    }

    if (email !== undefined) {
      if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
        res.status(400).json({ success: false, message: "A valid email address is required" });
        return;
      }
      const trimmedEmail = email.trim().toLowerCase();

      const [conflict] = await db
        .select()
        .from(user)
        .where(and(eq(user.email, trimmedEmail), sql`${user.id} != ${id}`));

      if (conflict) {
        res.status(409).json({ success: false, message: "A user with this email already exists" });
        return;
      }
      updateData.email = trimmedEmail;
    }

    if (role !== undefined) {
      const trimmedRole = String(role).toUpperCase();
      if (trimmedRole !== "ADMIN" && trimmedRole !== "STUDENT") {
        res.status(400).json({ success: false, message: "Role must be either 'ADMIN' or 'STUDENT'" });
        return;
      }
      updateData.role = trimmedRole as "ADMIN" | "STUDENT";
    }

    const [updatedUser] = await db
      .update(user)
      .set(updateData)
      .where(eq(user.id, id))
      .returning();

    res.status(200).json({
      success: true,
      message: "User updated successfully",
      data: updatedUser
    });
  } catch (error: any) {
    console.error("Error updating user:", error);
    if (error.code === "23505") {
      res.status(409).json({ success: false, message: "A user with this email already exists" });
      return;
    }
    res.status(500).json({ success: false, message: "Failed to update user", error: error.message });
  }
};

// DELETE /user/:id or /users/:id
export const deleteUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: "Invalid user ID. ID must be a positive integer." });
      return;
    }

    const [deletedUser] = await db.delete(user).where(eq(user.id, id)).returning();

    if (!deletedUser) {
      res.status(404).json({ success: false, message: `User with ID ${id} not found` });
      return;
    }

    res.status(200).json({
      success: true,
      message: "User deleted successfully",
      data: deletedUser
    });
  } catch (error: any) {
    console.error("Error deleting user:", error);
    res.status(500).json({ success: false, message: "Failed to delete user", error: error.message });
  }
};
