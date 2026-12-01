// Pages under /dev (the styleguide) are for building the app: they show on a
// laptop and on testrun2, and never on production.
export function devPagesAllowed(env: Record<string, string | undefined>): boolean {
  return env.RAILWAY_ENVIRONMENT_NAME !== "production";
}
