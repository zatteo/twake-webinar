// A section of a page: its heading, what it is about and an action beside
// them, in a frame when it holds one thing to act on.
// Upstream candidate: twake-mui has no section heading.
import { Box, radius, Typography } from '@linagora/twake-mui'
import { useId, type ReactElement, type ReactNode } from 'react'

export interface PageSectionProps {
  title: string
  description?: string | undefined
  action?: ReactNode
  framed?: boolean
  children: ReactNode
}

export function PageSection({
  title,
  description,
  action,
  framed = false,
  children
}: PageSectionProps): ReactElement {
  const titleId = useId()
  return (
    <Box
      component="section"
      aria-labelledby={titleId}
      sx={{
        mb: 3,
        p: 2,
        ...(framed && {
          border: 1,
          borderColor: 'divider',
          borderRadius: radius.lg
        })
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography id={titleId} variant="body1" component="h2">
            {title}
          </Typography>
          {description !== undefined && (
            <Typography
              variant="caption"
              component="p"
              color="textSecondary"
              sx={{ m: 0 }}
            >
              {description}
            </Typography>
          )}
        </Box>
        {action}
      </Box>
      {children}
    </Box>
  )
}
