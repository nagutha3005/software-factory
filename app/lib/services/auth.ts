// LOCAL STAND-IN – replace with real system
// Login check against invented users. No sessions or cookies. Server-side only.
import { scryptSync, timingSafeEqual } from "node:crypto";
import { readJson } from "./store";

export interface User {
  id: string;
  email: string;
  name: string;
  role: "customer" | "partner" | "admin";
  company: string;
}

type StoredUser = User & { passwordHash: string };

function matches(password: string, stored: string): boolean {
  const [, salt, hash] = stored.split("$");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  return timingSafeEqual(scryptSync(password, salt, expected.length), expected);
}

function withoutHash({ id, email, name, role, company }: StoredUser): User {
  return { id, email, name, role, company };
}

export async function getUser(id: string): Promise<User | undefined> {
  const user = (await readJson<StoredUser[]>("auth/users.json")).find((candidate) => candidate.id === id);
  return user && withoutHash(user);
}

export async function verifyLogin(email: string, password: string): Promise<User | null> {
  const wanted = email.trim().toLowerCase();
  const user = (await readJson<StoredUser[]>("auth/users.json")).find((candidate) => candidate.email === wanted);
  return user && matches(password, user.passwordHash) ? withoutHash(user) : null;
}
