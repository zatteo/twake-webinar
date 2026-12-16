// The picture of a room: the screen of the Twake Webinar icon, in the grey of
// the empty states, or in the blue of the icon where the room is the subject.
import { styled } from '@linagora/twake-mui'
import { useId, type ReactElement } from 'react'

const Svg = styled('svg')(({ theme }) => ({
  display: 'block',
  flexShrink: 0,
  color: theme.vars.palette.action.disabledBackground
}))

export interface RoomPictureProps {
  /** Its side, in px */
  size?: number
  /** In the blue of the Twake Webinar icon */
  brand?: boolean
}

export function RoomPicture({
  size = 88,
  brand = false
}: RoomPictureProps): ReactElement {
  const gradient = useId()
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 88 88"
      aria-hidden="true"
      data-testid="room-picture"
    >
      {brand && (
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.077" stopColor="#3186FF" />
            <stop offset="1" stopColor="#A2A6FF" />
          </linearGradient>
        </defs>
      )}
      <path
        fill={brand ? `url(#${gradient})` : 'currentColor'}
        d="M68 88H20C18.9391 88 17.9217 87.5786 17.1716 86.8284C16.4214 86.0783 16 85.0609 16 84C16 82.9391 16.4214 81.9217 17.1716 81.1716C17.9217 80.4214 18.9391 80 20 80H68C69.0609 80 70.0783 80.4214 70.8284 81.1716C71.5786 81.9217 72 82.9391 72 84C72 85.0609 71.5786 86.0783 70.8284 86.8284C70.0783 87.5786 69.0609 88 68 88ZM68 0H20C17.3736 0 14.7728 0.517315 12.3463 1.52241C9.91982 2.5275 7.71504 4.00069 5.85786 5.85786C2.10714 9.60859 0 14.6957 0 20V52C0 57.3043 2.10714 62.3914 5.85786 66.1421C7.71504 67.9993 9.91982 69.4725 12.3463 70.4776C14.7728 71.4827 17.3736 72 20 72H68C70.6264 72 73.2272 71.4827 75.6537 70.4776C78.0802 69.4725 80.285 67.9993 82.1421 66.1421C83.9993 64.285 85.4725 62.0802 86.4776 59.6537C87.4827 57.2272 88 54.6264 88 52V20C88 17.3736 87.4827 14.7728 86.4776 12.3463C85.4725 9.91982 83.9993 7.71504 82.1421 5.85786C80.285 4.00069 78.0802 2.5275 75.6537 1.52241C73.2272 0.517315 70.6264 0 68 0ZM52 39.48L40 46.4C39.3908 46.7518 38.6995 46.9366 37.996 46.9359C37.2925 46.9352 36.6016 46.749 35.9931 46.396C35.3845 46.0431 34.8799 45.5359 34.5299 44.9256C34.18 44.3153 33.9972 43.6235 34 42.92V29.08C33.9972 28.3765 34.18 27.6847 34.5299 27.0744C34.8799 26.4641 35.3845 25.9569 35.9931 25.604C36.6016 25.251 37.2925 25.0648 37.996 25.0641C38.6995 25.0634 39.3908 25.2482 40 25.6L52 32.52C52.6156 32.8689 53.1276 33.3748 53.4839 33.9862C53.8401 34.5975 54.0278 35.2924 54.0278 36C54.0278 36.7076 53.8401 37.4025 53.4839 38.0138C53.1276 38.6252 52.6156 39.1311 52 39.48Z"
      />
    </Svg>
  )
}
