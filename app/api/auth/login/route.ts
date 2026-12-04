import { NextResponse } from "next/server";
import { createSessionToken, safeEqual, SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/session";
import { loadUsers, normaliseUser } from "@/lib/users";

export async function POST(req: Request) {
  const { users, error } = loadUsers();
  if (error) {
    console.error(error);
    return NextResponse.json({ error: "Login is misconfigured (DASH_USERS). Check the server logs." }, { status: 500 });
  }
  if (users.size === 0) {
    return NextResponse.json({ error: "Login is not configured (DASH_USERS or DASH_USER / DASH_PASS)." }, { status: 500 });
  }

  let body: { username?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const username = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";

  // Always run a comparison (against a dummy for unknown users) to keep timing similar.
  const expected = users.get(normaliseUser(username));
  const passOk = safeEqual(password, expected ?? "#no-such-user#");
  if (!(expected !== undefined && passOk)) {
    await new Promise((r) => setTimeout(r, 400)); // slow down guessing
    return NextResponse.json({ error: "Incorrect username or password." }, { status: 401 });
  }

  const token = await createSessionToken(username);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return res;
}
