// deno-lint-ignore-file no-explicit-any
import { template as contactConfirmation } from './contact-confirmation.tsx'
import { template as welcome } from './welcome.tsx'
import { template as invoiceReady } from './invoice-ready.tsx'
import { template as businessNote } from './business-note.tsx'

export interface TemplateEntry {
  component: any
  subject: string | ((data: any) => string)
  displayName?: string
  previewData?: Record<string, unknown>
  to?: string
  /** Only our own server code may send this one: its words and links are not fixed. */
  serverOnly?: boolean
}

export const TEMPLATES: Record<string, TemplateEntry> = {
  'contact-confirmation': contactConfirmation,
  welcome: welcome,
  'invoice-ready': { ...invoiceReady, serverOnly: true },
  'business-note': businessNote,
}
