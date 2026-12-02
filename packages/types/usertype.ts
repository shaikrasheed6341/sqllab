export enum Role {
  ADMIN = "ADMIN",
  STUDENT = "STUDENT"
}

export interface usertype {
  id: number;
  name: string;
  email: string;
  Role: Role;
  created_at: Date;
  update_at: Date;
}

export interface UserType {
  id: number;
  name: string;
  email: string;
  role: Role | "ADMIN" | "STUDENT";
  created_at: Date;
  updated_at: Date;
}

export interface CreateUserInput {
  name: string;
  email: string;
  role?: Role | "ADMIN" | "STUDENT";
}

export interface UpdateUserInput {
  name?: string;
  email?: string;
  role?: Role | "ADMIN" | "STUDENT";
}
