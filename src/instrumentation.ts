export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getServerEnv } = await import("./server/config/env");
    const env = getServerEnv();

    if (env.DISABLE_SCHEDULER !== "1" && env.NODE_ENV !== "test") {
      const { startScheduler } = await import("@server/jobs/scheduler");
      startScheduler();
    }
  }
}
