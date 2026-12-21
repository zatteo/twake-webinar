import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import type { FramedIntent, PickOptions } from '@/application/drive'
import { useDrive } from '@/ui/drive/DriveProvider'
import { keys } from '@/ui/queries/keys'

export interface DrivePicker {
  /** The Workplace has an app that picks files (Drive) */
  isAvailable: boolean
  /** The intent of the picker for the dialog to frame; null off the Workplace */
  intent: FramedIntent | null
  isOpen: boolean
  /** The picked file is being downloaded from Drive */
  downloading: boolean
  open: () => void
  close: () => void
  /** The picker ended with this document: closes, then downloads the file */
  complete: (document: unknown) => void
}

/**
 * The Drive picker, as Twake Mail attaches a file from Drive: the person
 * picks one file in the dialog of the intent, the browser downloads it from
 * the temporary link Drive gives, and `onFile` gets it as if picked on the
 * computer.
 */
export function useDrivePicker({
  options,
  onFile,
  onError
}: {
  options: PickOptions
  onFile: (file: File) => void
  /** Drive gave no file, or its download failed */
  onError: () => void
}): DrivePicker {
  const drive = useDrive()
  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- one Drive per session, whose token stays out of the key
  const pickApp = useQuery({
    queryKey: keys.pickApp(),
    queryFn: () => (drive ? drive.findPickApp() : Promise.resolve(null)),
    enabled: drive !== null,
    staleTime: 5 * 60_000
  })
  const [isOpen, setIsOpen] = useState(false)
  const [downloading, setDownloading] = useState(false)
  // The latest callbacks, read when the download ends
  const latest = useRef({ onFile, onError })
  useEffect(() => {
    latest.current = { onFile, onError }
  })

  const complete = (document: unknown): void => {
    setIsOpen(false)
    if (drive === null) return
    const picked = drive.readPicked(document)
    if (picked === null) {
      onError()
      return
    }
    setDownloading(true)
    void (async () => {
      try {
        latest.current.onFile(await drive.download(picked))
      } catch {
        latest.current.onError()
      } finally {
        setDownloading(false)
      }
    })()
  }

  return {
    isAvailable: drive !== null && (pickApp.data ?? null) !== null,
    intent: drive?.picker(options) ?? null,
    isOpen,
    downloading,
    open: () => {
      setIsOpen(true)
    },
    close: () => {
      setIsOpen(false)
    },
    complete
  }
}
