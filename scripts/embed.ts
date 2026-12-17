import type { Report } from '../src/save/scan'

const slot = /<script id="atlas-seed" type="application\/json">\s*null\s*<\/script>/

// The browser's public entry point is also the input for a private copy.
// Fail closed if Vite changes the placeholder or a copy already has data.
export function assertPublicHtml(html: string) {
  if (!slot.test(html) || html.match(/\bid="atlas-seed"/g)?.length !== 1)
    throw new Error('Expected one empty seed placeholder in the public map.')
  if (/\bid="atlas-(?:icons|overview)"/.test(html))
    throw new Error('Private map imagery cannot be included in the public build.')
}

// Replace one empty seed only. Save filenames may contain arbitrary markup
// or replacement patterns, so use a substitution function and escape '<'.
export function embedReport(html: string, report: Report, overview = '', icons?: Record<string, string>) {
  assertPublicHtml(html)
  const payload = JSON.stringify(report).replaceAll('<', '\\u003c')
  const tiles = overview
    ? '<script id="atlas-overview" type="application/octet-stream">' + overview + '</script>'
    : ''
  const art = icons
    ? '<script id="atlas-icons" type="application/json">' +
      JSON.stringify(icons).replaceAll('<', '\\u003c') +
      '</script>'
    : ''
  return html.replace(
    slot,
    () => art + tiles + '<script id="atlas-seed" type="application/json">' + payload + '</script>',
  )
}
