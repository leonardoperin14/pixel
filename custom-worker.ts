// The OpenNext worker is generated before Wrangler bundles this entrypoint.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore The generated JavaScript module does not exist before the first build.
import openNextWorker from "./.open-next/worker.js";

export default {
  fetch: openNextWorker.fetch,

  async scheduled(_controller, env, ctx) {
    if (!env.APP_URL || !env.CRON_SECRET) {
      console.error(JSON.stringify({ event: "scheduled_maintenance_not_configured" }));
      return;
    }

    const response = await openNextWorker.fetch(
      new Request(new URL("/api/cron/expire-reservations", env.APP_URL), {
        method: "POST",
        headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
      }),
      env,
      ctx,
    );
    if (!response.ok) {
      console.error(JSON.stringify({
        event: "scheduled_maintenance_failed",
        status: response.status,
      }));
    }
  },
} satisfies ExportedHandler<CloudflareEnv>;
