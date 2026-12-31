/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Hr, Html, Preview, Section, Text } from 'npm:@react-email/components@0.0.22'
import { button, buttonWrap, container, footer, footerSmall, h1, hr, main, text, wordmark } from '../email-templates/theme.tsx'
import type { TemplateEntry } from './registry.ts'

interface Props {
  subject?: string
  businessName?: string
  heading?: string
  paragraphs?: string[]
  buttonLabel?: string
  url?: string
  contact?: string
}

// Sent for a Home Office user to their own client, so it names that user's business and nobody else.
const Email = ({ businessName = 'Your business', heading = '', paragraphs = [], buttonLabel, url, contact }: Props) => (
  <Html lang="en" dir="ltr">
    <Head><title>{businessName}</title></Head>
    <Preview>{heading}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={{ ...wordmark, margin: 0 }}>{businessName}</Text>
        <Hr style={{ ...hr, margin: '24px 0 44px' }} />
        <Heading style={h1}>{heading}</Heading>
        {paragraphs.map((p, n) => <Text key={n} style={{ ...text, color: '#404040', margin: '0 0 20px', whiteSpace: 'pre-line' as const }}>{p}</Text>)}
        {url ? <Section style={{ ...buttonWrap, margin: '28px 0 16px' }}><Button style={{ ...button, backgroundColor: '#171717' }} href={url}>{buttonLabel || 'Open'}</Button></Section> : null}
        <Hr style={hr} />
        {contact ? <Text style={footer}>{contact}</Text> : null}
        <Text style={footerSmall}>Sent by {businessName}</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: Email,
  subject: (d: Props) => d.subject || 'A message for you',
  displayName: 'Message from a business to its client',
  serverOnly: true,
  previewData: {
    subject: 'Invoice INV-0012 from Harbor Studio', businessName: 'Harbor Studio', heading: 'Your invoice is ready',
    paragraphs: ['Hi Jordan,', 'Your invoice for Website work is ready. $1,250.00 is due by January 15, 2027.'],
    buttonLabel: 'See my invoice', url: 'https://example.com', contact: 'Questions? Reply to this email.',
  },
} satisfies TemplateEntry
