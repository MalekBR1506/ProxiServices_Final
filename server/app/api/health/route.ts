import { connection } from "next/server";

export async function GET() {
  // Opt out of build-time prerendering: always answer at request time.
  await connection();
  return Response.json({ ok: true });
}
