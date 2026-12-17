import type { MouseEvent } from 'react'

/**
 * On what has its own click: a button or a link of the row, the cell of its
 * actions (a disabled button lets the click through to it), or a menu or a
 * dialog of the row, rendered outside it
 */
const isOnControl = (event: MouseEvent<HTMLElement>): boolean => {
  const target = event.target as Element
  return (
    !event.currentTarget.contains(target) ||
    target.closest('button, a, input, [role="button"], [data-row-actions]') !==
      null
  )
}

/** The props of a row that a click opens, anywhere but on its controls */
export const opensOnClick = (open: () => void) => ({
  className: 'u-c-pointer',
  onClick: (event: MouseEvent<HTMLElement>) => {
    // The second click of a double click: the row is already open
    if (event.detail > 1 || isOnControl(event)) return
    open()
  }
})
