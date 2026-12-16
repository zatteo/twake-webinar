import { Icon, PersonAdd } from '@linagora/twake-icons'
import {
  Avatar,
  Button,
  List,
  ListItem,
  ListItemText
} from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { initials, type Person, type RoomDetails } from '@/domain/room'
import { PageSection } from '@/ds/PageSection/PageSection'
import { useT } from '@/ui/i18n/useI18n'
import { useMe } from '@/ui/queries/account'
import { useCanShare } from '@/ui/rooms/useCanShare'

function PersonRow({
  person,
  detail
}: {
  person: Person
  /** What they are to the room */
  detail: string
}): ReactElement {
  const t = useT()
  const me = useMe()
  const name = person.name ?? person.email
  return (
    <ListItem disableGutters>
      <Avatar className="u-mr-1 u-flex-shrink-0" aria-hidden="true">
        {initials(person)}
      </Avatar>
      <ListItemText
        primary={
          person.email === me.data?.email ? t('people.you', { name }) : name
        }
        secondary={detail}
      />
    </ListItem>
  )
}

/** Who the room belongs to and is shared with, for its owner */
export function RoomPeople({
  room,
  onManage
}: {
  room: RoomDetails
  onManage: () => void
}): ReactElement {
  const t = useT()
  const canShare = useCanShare(room)
  return (
    <PageSection
      title={t('people.title')}
      description={t('people.count', {
        smart_count: 1 + room.members.length + room.invites.length
      })}
      action={
        canShare && (
          <Button
            variant="ghost"
            color="secondary"
            startIcon={<Icon icon={PersonAdd} />}
            onClick={onManage}
          >
            {t('people.manage')}
          </Button>
        )
      }
    >
      <List disablePadding data-testid="room-people">
        <PersonRow person={room.owner} detail={t('people.owner')} />
        {room.members.map(member => (
          <PersonRow
            key={member.email}
            person={member}
            detail={member.name ? member.email : t('people.member')}
          />
        ))}
        {room.invites.map(email => (
          <PersonRow
            key={email}
            person={{ userId: null, name: null, email }}
            detail={t('share.invited')}
          />
        ))}
      </List>
    </PageSection>
  )
}
