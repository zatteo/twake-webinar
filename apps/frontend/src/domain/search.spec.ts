import { describe, expect, it } from 'vitest'

import { matching } from '@/domain/search'

describe('matching', () => {
  it('keeps what has the search in its name, in any case', () => {
    const items = [{ name: 'Weekly' }, { name: 'Board' }]
    expect(matching(items, ' week ')).toEqual([{ name: 'Weekly' }])
    expect(matching(items, '')).toHaveLength(2)
  })
})
