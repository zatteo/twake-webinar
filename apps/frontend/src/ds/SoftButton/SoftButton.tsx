// The actions of a room, on its row and on its page: a grey button with
// 8px corners, which stays quiet when each row of a list has one.
// Upstream candidate: twake-mui's Button has no neutral filled variant.
import { Button, radius, styled } from '@linagora/twake-mui'

export const SoftButton = styled(Button)(({ theme }) => ({
  minHeight: 40,
  padding: theme.spacing(1, 2.5),
  borderRadius: radius.md,
  color: theme.vars.palette.text.primary,
  backgroundColor: theme.vars.palette.background.default,
  '&:hover': {
    backgroundColor: `color-mix(in srgb, ${theme.vars.palette.background.default}, ${theme.vars.palette.text.primary} 8%)`
  }
})) as typeof Button
