import { readdirSync, readFileSync } from 'node:fs'
import { assertPublicHtml } from './embed'

const files = readdirSync('dist', { withFileTypes: true })
if (files.length !== 1 || !files[0].isFile() || files[0].name !== 'index.html')
  throw new Error('The public build must contain only dist/index.html.')
assertPublicHtml(readFileSync('dist/index.html', 'utf8'))
console.log('Verified a single public HTML file with no embedded progress or private cache.')
