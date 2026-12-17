import type { Report } from '../src/save/scan'

// Replace one empty seed only. Save filenames may contain arbitrary markup
// or replacement patterns, so use a substitution function and escape '<'.
export function embedReport(html: string, report: Report, overview = '', icons?: Record<string, string>) {
  const slot = /<script id="atlas-seed" type="application\/json">\s*null\s*<\/script>/
  if (!slot.test(html)) throw new Error('Cannot find the empty seed placeholder in this build.')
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
