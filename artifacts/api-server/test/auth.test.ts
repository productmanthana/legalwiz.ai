import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";

if (!process.env.TEST_DATABASE_URL) throw new Error("Set TEST_DATABASE_URL to a separate test database with the schema applied.");
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
const { default: app } = await import("../src/app");
const { db, pool, usersTable, sessionsTable, casesTable } = await import("@workspace/db");
const { eq } = await import("drizzle-orm");

test("username/password accounts, session security and case permissions", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`;
  const suffix = randomBytes(6).toString("hex");
  const username = `owner_${suffix}`;
  const reviewerName = `reviewer_${suffix}`;
  const password = randomBytes(24).toString("base64url");
  const userIds: number[] = [];
  let cookie = "";
  let reviewerCookie = "";
  let caseId: number;
  let shareId: number;

  async function request(path: string, method = "GET", body?: unknown, session = "", headers: Record<string, string> = {}) {
    return fetch(`${base}${path}`, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(session ? { Cookie: session } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  function readCookie(response: Response) {
    return response.headers.get("set-cookie")!.split(";")[0]!;
  }

  try {
    await t.test("public session is empty and protected data is unauthorized", async () => {
      assert.deepEqual(await (await request("/auth/session")).json(), { user: null });
      assert.equal((await request("/cases")).status, 401);
    });
    await t.test("rejects weak passwords, invalid usernames and cross-origin writes", async () => {
      assert.equal((await request("/auth/register", "POST", { username, password: "short" })).status, 400);
      assert.equal((await request("/auth/register", "POST", { username: "bad name", password })).status, 400);
      assert.equal((await request("/auth/register", "POST", { username, password }, "", { Origin: "https://untrusted.example" })).status, 403);
      assert.equal((await request("/auth/sign-in", "POST", { username, password }, "", { Origin: "null" })).status, 403);
    });
    await t.test("registers with a salted hash and secure opaque session", async () => {
      const response = await request("/auth/register", "POST", { username: username.toUpperCase(), password }, "", { "X-Forwarded-Proto": "https" });
      assert.equal(response.status, 201);
      const user = await response.json();
      userIds.push(user.id);
      assert.equal(user.username, username);
      assert.equal(user.email, "");
      assert.equal(user.onboarded, false);
      assert.equal("passwordHash" in user, false);
      cookie = readCookie(response);
      const setCookie = response.headers.get("set-cookie")!;
      assert.ok(setCookie.includes("HttpOnly") && setCookie.includes("Secure") && setCookie.includes("SameSite=Lax"));
      const [stored] = await db.select().from(usersTable).where(eq(usersTable.id, user.id));
      assert.ok(stored!.passwordHash && stored!.passwordHash !== password);
      const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.userId, user.id));
      assert.ok(session!.tokenHash !== cookie.split("=")[1]);
      assert.equal((await request("/auth/register", "POST", { username, password })).status, 409);
      assert.equal((await request("/me", "GET", undefined, cookie)).status, 200);
    });
    await t.test("rejects bad credentials with the same generic error", async () => {
      const wrongPassword = await request("/auth/sign-in", "POST", { username, password: "incorrect-password" });
      const absentUser = await request("/auth/sign-in", "POST", { username: `missing_${suffix}`, password });
      assert.equal(wrongPassword.status, 401);
      assert.equal(absentUser.status, 401);
      assert.deepEqual(await wrongPassword.json(), await absentUser.json());
      assert.equal((await request("/cases", "GET", undefined, "fintrace_session=invalid")).status, 401);
    });
    await t.test("onboards and keeps cases private until explicitly shared by username", async () => {
      const response = await request("/auth/register", "POST", { username: reviewerName, password });
      assert.equal(response.status, 201);
      userIds.push((await response.json()).id);
      reviewerCookie = readCookie(response);
      assert.equal((await request("/me", "PATCH", { displayName: "Test owner", workspace: "client", role: "individual" }, cookie)).status, 200);
      const created = await request("/cases", "POST", { title: "Auth isolation test", caseType: "lokayukta_da", subjectName: "Fictitious subject" }, cookie);
      assert.equal(created.status, 201);
      caseId = (await created.json()).id;
      assert.equal((await request(`/cases/${caseId}`, "GET", undefined, reviewerCookie)).status, 404);
      const share = await request(`/cases/${caseId}/shares`, "POST", { username: reviewerName.toUpperCase(), accessRole: "reviewer" }, cookie);
      assert.equal(share.status, 201);
      const shared = await share.json();
      shareId = shared.id;
      assert.equal(shared.username, reviewerName);
      assert.equal((await request(`/cases/${caseId}`, "GET", undefined, reviewerCookie)).status, 200);
      assert.equal((await request(`/cases/${caseId}`, "PATCH", { title: "Must not change" }, reviewerCookie)).status, 403);
      assert.equal((await request(`/cases/${caseId}`, "DELETE", undefined, reviewerCookie)).status, 403);
      const list = await (await request("/cases", "GET", undefined, reviewerCookie)).json();
      assert.ok(list.some((c: { id: number }) => c.id === caseId));
      assert.equal((await request(`/shares/${shareId}`, "DELETE", undefined, cookie)).status, 204);
      assert.equal((await request(`/cases/${caseId}`, "GET", undefined, reviewerCookie)).status, 404);
    });
    await t.test("rotates sessions, revokes logout, accepts case-insensitive usernames", async () => {
      const oldCookie = cookie;
      const signedIn = await request("/auth/sign-in", "POST", { username: username.toUpperCase(), password }, cookie);
      assert.equal(signedIn.status, 200);
      cookie = readCookie(signedIn);
      assert.ok(cookie !== oldCookie);
      assert.equal((await request("/me", "GET", undefined, oldCookie)).status, 401);
      assert.equal((await request("/auth/sign-out", "POST", undefined, cookie)).status, 204);
      assert.equal((await request("/me", "GET", undefined, cookie)).status, 401);
      assert.deepEqual(await (await request("/auth/session", "GET", undefined, cookie)).json(), { user: null });
    });
    await t.test("expired sessions cannot access user data", async () => {
      await db.update(sessionsTable).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(sessionsTable.userId, userIds[1]!));
      assert.equal((await request("/me", "GET", undefined, reviewerCookie)).status, 401);
    });
    await t.test("throttles repeated password guessing", async () => {
      let response: Response;
      for (let attempt = 0; attempt < 11; attempt++) {
        response = await request("/auth/sign-in", "POST", { username: `limited_${suffix}`, password: "incorrect-password" });
      }
      assert.equal(response!.status, 429);
    });
  } finally {
    for (const id of userIds) {
      await db.delete(casesTable).where(eq(casesTable.ownerId, id));
      await db.delete(usersTable).where(eq(usersTable.id, id));
    }
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await pool.end();
  }
});
