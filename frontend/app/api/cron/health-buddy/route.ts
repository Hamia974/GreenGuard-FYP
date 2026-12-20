import { NextResponse } from "next/server";

/**
 * The Health buddy's daily 7:00 AM check (Pakistan time), started by Vercel Cron
 * (see vercel.json). Vercel calls this with "Authorization: Bearer <CRON_SECRET>";
 * it asks the Django backend to start the check, passing the same secret, and the
 * backend runs it in the background. Nothing here talks to an AI service.
 */

export const dynamic = "force-dynamic";
// A sleeping Render backend can take up to a minute to wake up.
export const maxDuration = 60;

function backendApi(): string | null {
  const proxy = process.env.API_PROXY_TARGET?.trim().replace(/\/+$/, "");
  if (proxy) return `${proxy}/api/v1`;
  const base = process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, "");
  return base && /^https?:\/\//.test(base) ? base : null;
}

async function startCheck(url: string, secret: string): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: { "X-Cron-Secret": secret },
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const api = backendApi();
  if (!api) return NextResponse.json({ ok: false, error: "Backend URL is not set." }, { status: 500 });
  const url = `${api}/health-buddy/scheduled-run/`;

  // Two tries: the first may only wake the backend up.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await startCheck(url, secret);
      const body = await response.json().catch(() => null);
      // 202 = started, 409 = a run is already going: both mean the check is happening.
      if (response.status === 202 || response.status === 409) {
        return NextResponse.json({ ok: true, status: response.status, body });
      }
      if (response.status < 500) {
        return NextResponse.json({ ok: false, status: response.status, body }, { status: 502 });
      }
    } catch {
      // Timed out or could not connect: the backend was probably asleep. Try again.
    }
  }
  return NextResponse.json({ ok: false, error: "The backend did not answer." }, { status: 504 });
}
