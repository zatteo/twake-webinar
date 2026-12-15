import type { ReactElement } from 'react'
import { Navigate, Route, Routes } from 'react-router'

import { AdminScreen } from '@/ui/admin/AdminScreen'
import { JoinScreen } from '@/ui/join/JoinScreen'
import { PublicRecordingsScreen } from '@/ui/recordings/PublicRecordingsScreen'
import { RecordingsScreen } from '@/ui/recordings/RecordingsScreen'
import { RoomScreen } from '@/ui/rooms/RoomScreen'
import { RoomsScreen } from '@/ui/rooms/RoomsScreen'
import { roomsPath } from '@/ui/rooms/sections'
import { NotFoundScreen } from '@/ui/shell/NotFoundScreen'
import { Shell } from '@/ui/shell/Shell'

export function AppRoutes(): ReactElement {
  return (
    <Routes>
      <Route path="/rooms/:friendlyId/join" element={<JoinScreen />} />
      <Route
        path="/rooms/:friendlyId/public_recordings"
        element={<PublicRecordingsScreen />}
      />
      <Route element={<Shell />}>
        <Route path="/" element={<RoomsScreen />} />
        {/* Its own list before the filters: the links to it still work */}
        <Route
          path="/shared"
          element={<Navigate to={roomsPath('shared')} replace />}
        />
        <Route
          path="/rooms/:friendlyId"
          element={<RoomScreen scope="mine" />}
        />
        <Route
          path="/rooms/:friendlyId/:view"
          element={<RoomScreen scope="mine" />}
        />
        <Route
          path="/shared/:friendlyId"
          element={<RoomScreen scope="shared" />}
        />
        <Route
          path="/shared/:friendlyId/:view"
          element={<RoomScreen scope="shared" />}
        />
        <Route path="/recordings" element={<RecordingsScreen />} />
        <Route path="/admin/*" element={<AdminScreen />} />
        <Route path="/auth/callback" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundScreen />} />
      </Route>
    </Routes>
  )
}
