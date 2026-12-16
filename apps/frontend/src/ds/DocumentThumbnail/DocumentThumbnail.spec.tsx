import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DocumentThumbnail } from '@/ds/DocumentThumbnail/DocumentThumbnail'

describe('DocumentThumbnail', () => {
  it('shows its fallback for a format it cannot draw', () => {
    render(
      <DocumentThumbnail
        source={null}
        label="Preview deck.pptx"
        fallback="no preview"
        onClick={() => undefined}
      />
    )
    expect(screen.getByText('no preview')).toBeInTheDocument()
  })
})
