import type { Request, Response, NextFunction } from "express";
import { and, eq, inArray, ne } from "drizzle-orm";
import { db, casesTable, caseSharesTable, usersTable, type User, type CaseRow } from "@workspace/db";
import { sessionUser } from "./auth";

export type AccessRole = "owner" | "editor" | "reviewer" | "investigator";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      appUser?: User;
    }
  }
}

/**
 * Platform super admins (users.is_super_admin). They manage firms and users, and are the only
 * accounts that see legal-search spend, billing and the full, all-user audit history.
 */
export function isSuperAdmin(user: { isSuperAdmin?: boolean }): boolean {
  return !!user.isSuperAdmin;
}

export function isAuditAdmin(user: { isSuperAdmin?: boolean }): boolean {
  return isSuperAdmin(user);
}

export function currentUser(req: Request): User {
  if (!req.appUser) throw new Error("requireUser middleware not mounted");
  return req.appUser;
}

/** Resolves the session cookie to an app user; 401 when signed out. */
export async function requireUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = await sessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  req.appUser = user;
  next();
}

export async function resolveCaseRole(user: User, c: CaseRow): Promise<AccessRole | null> {
  if (c.ownerId === user.id) return "owner";
  let role: AccessRole | null = null;
  if (user.email) {
    const [share] = await db
      .select()
      .from(caseSharesTable)
      .where(and(eq(caseSharesTable.caseId, c.id), eq(caseSharesTable.email, user.email.toLowerCase())));
    role = (share?.accessRole as AccessRole | undefined) ?? null;
  }
  // A firm admin can open and work on every case owned by someone in their firm.
  if (user.isFirmAdmin && user.firmId && role !== "editor") {
    const [owner] = await db.select({ firmId: usersTable.firmId }).from(usersTable).where(eq(usersTable.id, c.ownerId));
    if (owner?.firmId === user.firmId) role = "editor";
  }
  return role;
}

export type Need = "read" | "edit" | "investigate" | "owner";

function allowed(role: AccessRole, need: Need): boolean {
  switch (need) {
    case "read":
      return true;
    case "edit":
      return role === "owner" || role === "editor";
    case "investigate":
      return role === "investigator" || role === "owner";
    case "owner":
      return role === "owner";
  }
}

/**
 * Loads a case and checks the current user's access. Sends 404/403 and returns null on failure.
 * Investigators get read access plus queries/assessments; reviewers are read-only.
 */
export async function loadCase(
  req: Request,
  res: Response,
  caseId: number,
  need: Need = "read",
): Promise<{ c: CaseRow; role: AccessRole; user: User } | null> {
  const user = currentUser(req);
  if (!Number.isFinite(caseId)) {
    res.status(400).json({ error: "Invalid case id" });
    return null;
  }
  const [c] = await db.select().from(casesTable).where(eq(casesTable.id, caseId));
  if (!c) {
    res.status(404).json({ error: "Case not found" });
    return null;
  }
  const role = await resolveCaseRole(user, c);
  if (!role) {
    res.status(404).json({ error: "Case not found" });
    return null;
  }
  if (!allowed(role, need)) {
    res.status(403).json({ error: `Your access role (${role}) does not permit this action` });
    return null;
  }
  return { c, role, user };
}

/** All case ids visible to the user, with role. */
export async function accessibleCases(user: User): Promise<{ c: CaseRow; role: AccessRole }[]> {
  const owned = await db.select().from(casesTable).where(eq(casesTable.ownerId, user.id));
  const result: { c: CaseRow; role: AccessRole }[] = owned.map((c) => ({ c, role: "owner" as const }));
  if (user.email) {
    const shared = await db
      .select({ c: casesTable, role: caseSharesTable.accessRole })
      .from(caseSharesTable)
      .innerJoin(casesTable, eq(casesTable.id, caseSharesTable.caseId))
      .where(eq(caseSharesTable.email, user.email.toLowerCase()));
    for (const s of shared) {
      if (!result.some((r) => r.c.id === s.c.id)) result.push({ c: s.c, role: s.role as AccessRole });
    }
  }
  if (user.isFirmAdmin && user.firmId) {
    const members = await db.select({ id: usersTable.id }).from(usersTable).where(and(eq(usersTable.firmId, user.firmId), ne(usersTable.id, user.id)));
    if (members.length) {
      const firmCases = await db.select().from(casesTable).where(inArray(casesTable.ownerId, members.map((m) => m.id)));
      for (const c of firmCases) {
        const i = result.findIndex((r) => r.c.id === c.id);
        if (i < 0) result.push({ c, role: "editor" });
        else if (result[i]!.role !== "owner") result[i] = { c, role: "editor" };
      }
    }
  }
  return result;
}

export function intParam(req: Request, name: string): number {
  const raw = req.params[name];
  const v = Array.isArray(raw) ? raw[0] : raw;
  return parseInt(String(v), 10);
}
