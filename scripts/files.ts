import { readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { MAX_ARCHIVE } from '../src/save/jsav'
import { scanFiles } from '../src/save/scan'

// Only look in the top level of Documents and only for story save names.
// Dates inside each JSAV determine the order, even for renamed ZIP copies.
export function documentsSaves(dir = join(homedir(), 'Documents')) {
  const supported =
    /^(?:SARC\d{4}|memory\.dat|Grand[ _]Theft[ _]Auto[ _]VI[ _]PPSA\d+[ _]dec(?:[ _-]*\(?\d+\)?)?\.zip)$/i
  return readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && supported.test(f.name))
    .map((f) => join(dir, f.name))
}
export function fromFiles(paths: string[]) {
  if (!paths.length) paths = documentsSaves()
  if (!paths.length)
    throw new Error(
      'No PS5 story saves in Documents. Pass a decrypted ZIP, SARC file or memory.dat as an argument.',
    )
  let total = 0
  const inputs = paths.map((path) => {
    const stat = statSync(path)
    if (!stat.isFile()) throw new Error('Select a decrypted ZIP or story save file.')
    total += stat.size
    if (total > MAX_ARCHIVE) throw new Error('More than 256 MB selected. Specify individual files.')
    return { name: basename(path), bytes: readFileSync(path) }
  })
  return scanFiles(inputs)
}
