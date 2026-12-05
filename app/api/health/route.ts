import { getZhihuProviderStatus } from "@/lib/zhihu-cli";

export function GET() {
  const supabaseConfigured = Boolean(
    process.env.SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.SUPABASE_SECRET_KEY),
  );
  const zhihu = getZhihuProviderStatus();

  return Response.json(
    {
      ok: supabaseConfigured && zhihu.configured,
      service: "questionverse",
      checks: {
        supabaseConfigured,
        zhihuCliAvailable: zhihu.cliAvailable,
        zhihuHttpCredentialConfigured: zhihu.httpCredentialConfigured,
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: supabaseConfigured && zhihu.configured ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
