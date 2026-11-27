export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.DISABLE_SCHEDULER !== "1" &&
    process.env.NODE_ENV !== "test"
  ) {
    const { startScheduler } = await import("./lib/scheduler");
    startScheduler();
  }
}
