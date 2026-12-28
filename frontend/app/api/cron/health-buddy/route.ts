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

// Keep trying until shortly before maxDuration: a waking Render service can
// hold the request for ~35 s, or answer 502/503 at once until it is up.
const GIVE_UP_AFTER_MS = 55_000;
const PAUSE_MS = 5_000;

async function startCheck(url: string, secret: string, timeoutMs: number): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: { "X-Cron-Secret": secret },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

function reasonOf(error: unknown): string {
  if (error instanceof Error) {
    const cause = (error as Error & { cause?: unknown }).cause;
    const detail = cause instanceof Error ? `: ${cause.message}` : "";
    return `${error.name}: ${error.message}${detail}`;
  }
  return String(error);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const api = backendApi();
  if (!api) return NextResponse.json({ ok: false, error: "Backend URL is not set." }, { status: 500 });
  const url = `${api}/health-buddy/scheduled-run/`;

  const started = Date.now();
  const failures: string[] = [];
  for (let attempt = 1; ; attempt += 1) {
    const left = GIVE_UP_AFTER_MS - (Date.now() - started);
    if (left < 1_000) break;
    try {
      const response = await startCheck(url, secret, left);
      const body = await response.json().catch(() => null);
      // 202 = started, 409 = a run is already going: both mean the check is happening.
      if (response.status === 202 || response.status === 409) {
        return NextResponse.json({ ok: true, status: response.status, attempts: attempt, body });
      }
      if (response.status < 500) {
        console.error(`[cron/health-buddy] backend answered ${response.status}`, body);
        return NextResponse.json({ ok: false, status: response.status, body }, { status: 502 });
      }
      failures.push(`try ${attempt}: HTTP ${response.status}`);
    } catch (error) {
      failures.push(`try ${attempt}: ${reasonOf(error)}`);
    }
    console.error(`[cron/health-buddy] ${failures.at(-1)} after ${Date.now() - started} ms`);
    // The backend may be waking up: wait, then try again.
    if (GIVE_UP_AFTER_MS - (Date.now() - started) <= PAUSE_MS) break;
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
  return NextResponse.json(
    { ok: false, error: "The backend did not answer.", failures },
    { status: 504 },
  );
}
