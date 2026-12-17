import runtimeLicenses from '../../notices/runtime-licenses.txt?raw'
import hashLicense from '../../notices/hash-database-LICENSE.txt?raw'
import garageNotice from '../../notices/save-garage-NOTICE.txt?raw'
import garageLicense from '../../notices/save-garage-LICENSE.txt?raw'
import { CardCredit } from './Credits'
import { useState } from 'react'
import { Check, Circle, CircleHelp, Download, FileUp, Trash2 } from 'lucide-react'
import { Dialog } from './Saves'
import { downloadBackup, type Profile } from '../progress'

export function Settings({
  profile,
  close,
  labels,
  reset,
  restore,
  importSave,
  saveGuide,
}: {
  profile: Profile
  close: () => void
  labels: () => void
  reset: () => void
  restore: () => void
  importSave: () => void
  saveGuide: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  return (
    <Dialog kicker="Leonida Atlas" title="Settings & data" close={close}>
      <div className="dialog-body settings">
        <button className="task" aria-pressed={profile.labels} onClick={labels}>
          {profile.labels ? <Check /> : <Circle />}Show district names
        </button>
        <div className="section-label">Progress</div>
        <button className="setting" onClick={importSave}>
          <FileUp />
          Import PS5 save
        </button>
        <button className="setting" onClick={() => downloadBackup(profile)}>
          <Download />
          Export map backup
        </button>
        <button className="setting" onClick={restore}>
          <FileUp />
          Restore map backup
        </button>
        <button className="setting danger" onClick={() => (confirm ? reset() : setConfirm(true))}>
          <Trash2 />
          {confirm ? 'Confirm reset of all ticks and save data' : 'Reset progress'}
        </button>
        <p>
          Progress, personal pins and routes stay in this browser. Export a backup to move them to another
          device. Reset keeps your pins and route.
        </p>
        {import.meta.env.PROD && /^https?:$/.test(location.protocol) && (
          <p>
            <a href="./index.html" download="Leonida-Atlas-Offline.html">
              Download the offline map
            </a>
            . The HTML file starts with an empty checklist. Restore a map backup to bring your progress along.
          </p>
        )}
        <div className="section-label">Importing a save</div>
        <button className="setting" onClick={saveGuide}>
          <CircleHelp />
          Get a decrypted save with GarlicTransfer
        </button>
        <p>
          Choose the decrypted ZIP, individual SARC files or memory.dat. Use Compare saves to see new finds
          before applying a slot. The slot with the newest in-game timestamp is selected first. Leonida Atlas
          never uploads or edits your save files.
        </p>
        <p>
          Icons, street imagery, location photos and optional wildlife positions load from public map servers.
          These requests can reveal the area you’re viewing. Switch to Roads to use the bundled street
          network.
        </p>
        <p>
          <a href="https://github.com/Steez-47/better-interactive-vi#readme" target="_blank" rel="noreferrer">
            Map guide and source on GitHub
          </a>
          . Keep your saves and map backups out of public issues.
        </p>
        <div className="credits">
          <div className="section-label">Credits</div>
          <p>
            Independent fan map. Location data, icons and road geometry from{' '}
            <a href="https://jeanropke.github.io/GTAVIMap/" target="_blank" rel="noreferrer">
              Jeanropke’s GTAVIMap
            </a>
            . GTA VI names and imagery © Rockstar Games and Take-Two Interactive.
          </p>
          <p>
            Save identifiers from{' '}
            <a target="_blank" rel="noreferrer" href="https://github.com/NotHGM/gta6-hash-database">
              GTA 6 Hash Database
            </a>
            . For the card item lookup, we used numeric item pairs. <CardCredit />. This independent map is
            unaffiliated with that project.
          </p>
          <details>
            <summary>Licenses and notices</summary>
            <pre>{[runtimeLicenses, hashLicense, garageNotice, garageLicense].join('\n\n')}</pre>
          </details>
        </div>
      </div>
    </Dialog>
  )
}
