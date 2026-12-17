/** The widths of a phone, of a tablet and of a desktop window, in pixels */
export const WIDTHS = { phone: 393, tablet: 960, desktop: 1440 }

const matches = (query: string, width: number): boolean => {
  const min = /min-width:\s*([\d.]+)px/.exec(query)?.[1]
  const max = /max-width:\s*([\d.]+)px/.exec(query)?.[1]
  if (min === undefined && max === undefined) return false
  return width >= Number(min ?? 0) && width <= Number(max ?? Infinity)
}

/**
 * Gives the window a width, before the render: jsdom has no `matchMedia`,
 * and without it a screen is neither a phone nor a desktop.
 */
export function setWindowWidth(width: number): void {
  window.matchMedia = query => ({
    matches: matches(query, width),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false
  })
}
