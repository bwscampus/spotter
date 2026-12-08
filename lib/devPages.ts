// Pages under /dev (the styleguide) are for building the app. They show while
// developing (next dev) and on testrun2, and nowhere else: if the environment
// can't be told, they stay hidden.
export function devPagesAllowed(env: Record<string, string | undefined>): boolean {
  return env.NODE_ENV === "development" || env.RAILWAY_ENVIRONMENT_NAME === "testrun2";
}
