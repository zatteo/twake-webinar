// Plays the platform on the stack: publishes its events on the exchanges the
// backend binds its queue to, through the management API of RabbitMQ.
import { expect } from '@playwright/test'

const EXCHANGES = 'http://127.0.0.1:15673/api/exchanges/%2F'

const EXCHANGE_OF = {
  'organization.blocked': 'billing',
  'organization.unblocked': 'billing',
  'user.settings.updated': 'settings'
} as const

/** Publishes an event, and checks that a queue is bound to receive it. */
export async function publishEvent(
  name: keyof typeof EXCHANGE_OF,
  body: Record<string, unknown>
): Promise<void> {
  const response = await fetch(`${EXCHANGES}/${EXCHANGE_OF[name]}/publish`, {
    method: 'POST',
    headers: {
      authorization: `Basic ${Buffer.from('guest:guest').toString('base64')}`,
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      routing_key: name,
      properties: { content_type: 'application/json', delivery_mode: 2 },
      payload: JSON.stringify({ ...body, timestamp: new Date().toISOString() }),
      payload_encoding: 'string'
    })
  })
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ routed: true })
}
