import type { Request, Response } from "express";
import { createHash, randomBytes } from "node:crypto";

const VISITOR_COOKIE = "vg_visitor";

function readCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

/**
 * An anonymous, random id for a public visitor (one like per episode, "your comment" checks).
 * It carries no personal data and is set as an HttpOnly cookie for a year.
 */
export function visitorId(req: Request, res: Response): string {
  const existing = readCookie(req, VISITOR_COOKIE);
  if (existing && /^[a-f0-9]{32}$/.test(existing)) return existing;
  const id = randomBytes(16).toString("hex");
  res.cookie(VISITOR_COOKIE, id, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 365 * 86_400_000 });
  return id;
}

/** The caller's IP as seen by the first proxy (Replit forwards it in X-Forwarded-For). */
export function clientIp(req: Request): string {
  const fwd = String(req.headers["x-forwarded-for"] ?? "").split(",")[0]?.trim();
  return fwd || req.socket.remoteAddress || "";
}

/** IPs are never stored raw: a salted hash is enough to rate-limit and to spot abuse. */
export function ipHash(req: Request): string {
  return createHash("sha256").update(`${process.env.SESSION_SECRET ?? "vg"}:${clientIp(req)}`).digest("hex");
}

/** "203.0.113.x" / "2001:db8:85a3::/48" — enough for a person to recognise a device, not to locate it. */
export function ipPrefix(req: Request): string | null {
  const ip = clientIp(req).replace(/^::ffff:/, "");
  if (!ip) return null;
  if (ip.includes(".")) return ip.split(".").slice(0, 3).join(".") + ".x";
  return ip.split(":").slice(0, 3).join(":") + "::/48";
}

/** Simple in-memory sliding-window limiter, per key. */
export function makeLimiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string): boolean => {
    const now = Date.now();
    const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= max) {
      hits.set(key, list);
      return false;
    }
    list.push(now);
    hits.set(key, list);
    if (hits.size > 50_000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
    return true;
  };
}
