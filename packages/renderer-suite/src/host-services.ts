import type { RichCommand, StoredFile } from '@formancy/spec'

/** What a field tells an uploader about the file it is sending. Each renderer declares this and the types below for itself. */
export interface UploadOptions {
  field: string
  signal: AbortSignal
  onProgress(this: void, sent: number, total: number): void
}
export type Uploader = (file: File, options: UploadOptions) => Promise<StoredFile>
export type Scanner = (request: { label: string; path: string }) => Promise<string | null>
export interface RichTextEditorHandle {
  value: () => string
  setValue: (value: string) => void
  run: (command: RichCommand, href?: string) => void
  isActive: (command: RichCommand) => boolean
  update?: (state: RichTextEditorState) => void
  destroy: () => void
}
export interface RichTextEditorState {
  readonly editable: boolean
  readonly attributes: Readonly<Record<string, string>>
}
export interface RichTextEditorMount extends RichTextEditorState {
  readonly element: Element
  readonly value: string
  readonly onChange: (value: string) => void
}
export type RichTextEditorFactory = (mount: RichTextEditorMount) => RichTextEditorHandle

/** What a host gives its forms, where it has it. */
export interface HostServices {
  readonly uploader?: Uploader
  readonly scanner?: Scanner
  readonly richTextEditor?: RichTextEditorFactory
}
