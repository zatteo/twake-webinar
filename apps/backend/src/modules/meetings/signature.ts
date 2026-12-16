// The links given to BBB carry a token, so that only BBB can use them.
import { createHmac, timingSafeEqual } from 'node:crypto'

export function sign(secret: string, value: string): string {
  return createHmac('sha256', secret).update(value).digest('base64url')
}

export function verify(secret: string, value: string, token: string): boolean {
  const expected = Buffer.from(sign(secret, value))
  const given = Buffer.from(token)
  return expected.length === given.length && timingSafeEqual(expected, given)
}
