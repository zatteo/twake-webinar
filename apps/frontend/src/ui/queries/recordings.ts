import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult
} from '@tanstack/react-query'

import type { RecordingChanges } from '@/application/recordings'
import type { Recording } from '@/domain/recording'
import { useWebinarApi } from '@/ui/api/WebinarApiProvider'
import { keys } from '@/ui/queries/keys'
import { useFailureAlert } from '@/ui/shell/useFailureAlert'

/** The recordings of the person whose name holds `query`, every one without */
export function useMyRecordings(
  query: string,
  enabled = true
): UseQueryResult<Recording[]> {
  const api = useWebinarApi()
  return useQuery({
    queryKey: keys.myRecordings(query),
    queryFn: () => api.myRecordings(query),
    enabled
  })
}

/** Read again every 10 seconds while BBB still processes some */
export function useRoomRecordings(
  friendlyId: string,
  processing: boolean
): UseQueryResult<Recording[]> {
  const api = useWebinarApi()
  return useQuery({
    queryKey: keys.roomRecordings(friendlyId),
    queryFn: () => api.roomRecordings(friendlyId),
    refetchInterval: processing ? 10_000 : false
  })
}

export function usePublicRecordings(
  friendlyId: string
): UseQueryResult<Recording[]> {
  const api = useWebinarApi()
  return useQuery({
    queryKey: keys.publicRecordings(friendlyId),
    queryFn: () => api.publicRecordings(friendlyId)
  })
}

/** A change of recordings, after which every list of them is read again */
function useRecordingsChange<T>(
  change: (value: T) => Promise<void>,
  after: { onSuccess?: () => void; onError?: () => void }
): UseMutationResult<void, Error, T> {
  const client = useQueryClient()
  return useMutation({
    ...after,
    mutationFn: change,
    onSettled: () => client.invalidateQueries({ queryKey: keys.recordings() })
  })
}

export function useChangeRecording(
  recordId: string,
  onChanged: () => void
): UseMutationResult<void, Error, RecordingChanges> {
  const api = useWebinarApi()
  return useRecordingsChange(
    changes => api.changeRecording(recordId, changes),
    { onSuccess: onChanged }
  )
}

export function useDeleteRecording(
  recordId: string
): UseMutationResult<void, Error, void> {
  const api = useWebinarApi()
  return useRecordingsChange(() => api.deleteRecording(recordId), {
    onError: useFailureAlert()
  })
}
