// Runs once when the Next.js server starts. The configuration check is Node-only,
// so it is imported only in the Node runtime (Next's documented pattern).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { refuseUnsafeConfig } = await import("./lib/server/startup");
    refuseUnsafeConfig();
    const { startHousekeeping } = await import("./lib/server/housekeeping");
    startHousekeeping();
  }
}

// Every server error, as one JSON line in Railway's logs (OPS-6): lib/errorLine.ts says what it may carry.
export const onRequestError: import("next").Instrumentation.onRequestError = async (err, request, context) => {
  const { errorLine } = await import("./lib/errorLine");
  console.error(JSON.stringify(errorLine(err, request, context)));
};
