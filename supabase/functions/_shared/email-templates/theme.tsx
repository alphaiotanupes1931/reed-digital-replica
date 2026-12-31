/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Container,
  Head,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'

// Instagram-style email system: white canvas, centered wordmark, generous
// whitespace, hairline dividers, one bold pill CTA, tiny muted footer.
export const font =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "Figtree", Helvetica, Arial, sans-serif'

export const brand = '#BE9B32'

export const main = {
  backgroundColor: '#ffffff',
  fontFamily: font,
  margin: '0',
  padding: '0',
}

export const container = {
  width: '100%',
  maxWidth: '520px',
  margin: '0 auto',
  padding: '56px 40px 64px',
}

export const wordmark = {
  fontSize: '13px',
  fontWeight: 700 as const,
  letterSpacing: '0.18em',
  textTransform: 'uppercase' as const,
  color: '#171717',
  textAlign: 'center' as const,
  margin: '0 0 18px',
  textDecoration: 'none',
}

export const rule = {
  width: '48px',
  height: '2px',
  lineHeight: '2px',
  fontSize: '1px',
  backgroundColor: brand,
}

export const h1 = {
  fontSize: '26px',
  lineHeight: '1.3',
  fontWeight: 700 as const,
  letterSpacing: '-0.02em',
  color: '#171717',
  textAlign: 'center' as const,
  margin: '0 0 20px',
}

export const text = {
  fontSize: '16px',
  lineHeight: '1.7',
  color: '#737373',
  textAlign: 'center' as const,
  margin: '0 0 32px',
}

export const buttonWrap = { textAlign: 'center' as const, margin: '8px 0 16px' }

export const button = {
  display: 'inline-block',
  backgroundColor: brand,
  color: '#ffffff',
  fontSize: '16px',
  fontWeight: 600 as const,
  borderRadius: '9999px',
  padding: '16px 40px',
  textDecoration: 'none',
}

export const code = {
  display: 'block',
  fontSize: '32px',
  fontWeight: 700 as const,
  letterSpacing: '0.28em',
  color: '#171717',
  textAlign: 'center' as const,
  backgroundColor: '#fafafa',
  border: '1px solid #ededed',
  borderRadius: '16px',
  padding: '26px 12px',
  margin: '8px 0 16px',
}

export const hr = {
  border: 'none',
  borderTop: '1px solid #ededed',
  margin: '56px 0 28px',
}

export const footer = {
  fontSize: '13px',
  lineHeight: '1.7',
  color: '#737373',
  textAlign: 'center' as const,
  margin: '0 0 10px',
}

export const footerName = {
  ...footer,
  fontSize: '11px',
  fontWeight: 700 as const,
  letterSpacing: '0.16em',
  textTransform: 'uppercase' as const,
  color: '#404040',
  margin: '0 0 4px',
}

export const footerSmall = { ...footer, fontSize: '12px', margin: '16px 0 0' }

export const link = { color: '#737373', textDecoration: 'underline' }

interface ShellProps {
  siteName: string
  siteUrl?: string
  preview: string
  children: React.ReactNode
  footerNote?: string
}

export const EmailShell = ({
  siteName,
  siteUrl = 'https://reeddigitalgroup.com',
  preview,
  children,
  footerNote,
}: ShellProps) => (
  <Html lang="en" dir="ltr">
    <Head>
      <title>{siteName}</title>
    </Head>
    <Preview>{preview}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={wordmark}>{siteName}</Text>
        {/* A table cell, because Outlook ignores the size and centering of a plain block. */}
        <table role="presentation" align="center" width="48" cellPadding={0} cellSpacing={0} style={{ margin: '0 auto 48px' }}>
          <tbody>
            <tr>
              <td width="48" height="2" style={rule} />
            </tr>
          </tbody>
        </table>
        <Section>{children}</Section>
        {footerNote ? <Text style={{ ...footer, margin: '32px 0 0' }}>{footerNote}</Text> : null}
        <Hr style={{ ...hr, margin: '32px 0 28px' }} />
        <Text style={footerName}>{siteName}</Text>
        <Text style={footer}>
          <Link href={siteUrl} style={link}>{siteUrl.replace(/^https?:\/\/(www\.)?|\/.*$/g, '')}</Link>
        </Text>
        <Text style={footerSmall}>
          This is an automatic email. Please do not share links in it with anyone.
        </Text>
      </Container>
    </Body>
  </Html>
)
