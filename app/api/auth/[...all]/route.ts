import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/server/betterAuth";

// Better Auth's endpoints: Google's return, the emailed link, sending a link, sign out, the session.
export async function GET(request: Request): Promise<Response> {
  return toNextJsHandler(getAuth()).GET(request);
}

export async function POST(request: Request): Promise<Response> {
  return toNextJsHandler(getAuth()).POST(request);
}
