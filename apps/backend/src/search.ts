import type { FastifyRequest } from 'fastify'
import { z } from 'zod'

const searchQuery = z.object({ q: z.string().trim().max(100).default('') })

/** The text a list is searched for; answers 400 when it is too long */
export function searchedText(request: FastifyRequest): string {
  const parsed = searchQuery.safeParse(request.query)
  if (parsed.success) return parsed.data.q
  throw Object.assign(new Error('invalid search'), {
    statusCode: 400,
    code: 'invalid_request'
  })
}
