import { readFileSync } from 'node:fs'

/** The version of the backend, as released */
export const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
) as { version: string }
