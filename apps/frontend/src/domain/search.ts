/** The rooms or the recordings whose name holds the search, in any case */
export function matching<T extends { name: string }>(
  items: readonly T[],
  search: string
): T[] {
  const query = search.trim().toLowerCase()
  return items.filter(item => item.name.toLowerCase().includes(query))
}
