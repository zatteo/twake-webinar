/** A file Drive stored */
export interface SavedFile {
  id: string
  name: string
  dirId: string
}

/** A file for Drive to download, and the name to give it */
export interface FileToSave {
  url: string
  name: string
  size: number
}

/** A file picked in Drive, and a link to download it for a few minutes */
export interface PickedFile {
  name: string
  /** Bytes, null when Drive does not say */
  size: number | null
  mimeType: string | null
  downloadLink: string
}

/** What the Drive picker offers */
export interface PickOptions {
  /** The button that picks the file, in the language of the app */
  label: string
  /** MIME types the file may have */
  accept: string[]
  /** Largest file, in bytes */
  maxFileSize: number
  theme: 'light' | 'dark'
}

/**
 * What the dialog gives the frame of an intent: the options of
 * cozy-interapp's `start` that twake-mui's `IntentDialog` uses
 */
export interface IntentFrameOptions {
  title: string
  focus: boolean
  onReadyToUse: () => void
  onHideCross: () => void
  onShowCross: () => void
  onResize: (resize: {
    dimensions: {
      width?: number
      height?: number
      maxWidth?: number
      maxHeight?: number
    }
  }) => void
}

/** An intent of the Workplace for a dialog to frame, and how to start it */
export interface FramedIntent {
  action: string
  type: string
  data: Record<string, unknown>
  /** `create` of cozy-interapp's `Intents` */
  create: (
    action: string,
    type: string,
    data?: Record<string, unknown>
  ) => {
    start: (
      element: HTMLElement,
      options: IntentFrameOptions
    ) => Promise<unknown> & { stop: () => void }
  }
}

/**
 * Twake Drive on the person's Workplace, which stores files from a URL and
 * lets the person pick one of theirs
 */
export interface Drive {
  /**
   * The slug of the installed app that stores files from a URL (Drive), null
   * when the Workplace has none.
   */
  findUploadApp: () => Promise<string | null>
  /**
   * Stores the file in the meetings folder of Drive: the Workplace downloads
   * it, the browser never sees its bytes. The frame of the intent has no
   * interface and goes in `container`, hidden. Resolves with what Drive
   * stored, null when it took too long or stored something else; rejects
   * when Drive answers an error.
   */
  saveUrl: (
    file: FileToSave,
    container: HTMLElement,
    frameTitle: string
  ) => Promise<SavedFile | null>
  /** The address of the file in the app, null when the Workplace gives none */
  fileUrl: (appSlug: string, fileId: string) => Promise<string | null>
  /** The slug of the installed app that picks files (Drive), or null */
  findPickApp: () => Promise<string | null>
  /**
   * The picker of Drive, an intent to frame in a dialog, with one action:
   * take the file (no link to share).
   */
  picker: (options: PickOptions) => FramedIntent
  /**
   * The file the picker ended with, null when it gave none that can be
   * downloaded
   */
  readPicked: (document: unknown) => PickedFile | null
  /** The content of a picked file, from its download link */
  download: (file: PickedFile) => Promise<File>
}
