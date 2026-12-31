// Run: deno test -A --no-check --config supabase/functions/send-transactional-email/deno.json <this file>
import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { template } from './business-note.tsx'

Deno.test('a client email names only the business that sent it', async () => {
  for (const data of [{}, template.previewData]) {
    for (const plainText of [false, true]) {
      const out = await renderAsync(React.createElement(template.component, data), { plainText })
      if (/reed\s*digital|home\s*office/i.test(out)) throw new Error('Another company is named in the email')
      const name = 'businessName' in data ? data.businessName : 'Your business'
      if (!out.replaceAll('<!-- -->', '').includes(`Sent by ${name}`)) throw new Error('The sender line is missing')
    }
  }
})
