// The database of the tests that need one. Without its URL they are skipped,
// except in the CI, where a skipped suite would pass unseen.
export function testDatabaseUrl(
  name: 'RLS_DATABASE_URL' | 'RLS_OWNER_DATABASE_URL'
): string | undefined {
  const url = process.env[name]
  if (!url && process.env.CI) {
    throw new Error(`${name} is not set: the CI runs the database tests`)
  }
  return url
}
