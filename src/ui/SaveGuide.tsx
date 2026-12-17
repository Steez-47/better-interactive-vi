import { FileUp } from 'lucide-react'
import { Dialog } from './Saves'

export function SaveGuide({ close, importSave }: { close: () => void; importSave: () => void }) {
  return (
    <Dialog kicker="GarlicTransfer · Desktop guide" title="Get a decrypted PS5 save" close={close}>
      <div className="dialog-body save-guide">
        <p>
          You don’t need to jailbreak your PS5. GarlicTransfer’s remote option sends your save to a
          GarlicSaves volunteer console for decryption. Leonida Atlas reads the exported ZIP locally.
        </p>
        <ol>
          <li>
            <b>Prepare your PS5.</b> Use current PS5 system software. Save in GTA VI, close the game and leave
            the console on the home screen. Connect your PC and PS5 to the same network.
          </li>
          <li>
            <b>
              Set up{' '}
              <a
                href="https://github.com/earthonion/GarlicTransfer/releases/latest"
                target="_blank"
                rel="noreferrer"
              >
                GarlicTransfer
              </a>
              .
            </b>{' '}
            Under <strong>Settings → Oracle</strong>, enable <strong>Use remote oracle</strong> and choose{' '}
            <strong>Authorize this installation</strong>. Check the code and approve it with your GarlicSaves
            account.
          </li>
          <li>
            <b>Download your saves.</b> Choose <strong>Console → Find PlayStations</strong>, select your PS5
            and follow the pairing prompts. Under <strong>Download → Browse Console Saves</strong>, select all
            GTA VI saves for your profile and choose <strong>Download selected</strong>.
          </li>
          <li>
            <b>Export every slot.</b> In <strong>Library</strong>, open the menu on the{' '}
            <strong>Grand Theft Auto VI</strong> game row and choose <strong>Decrypt all and export</strong>.
            A single save’s menu exports just that slot. Plain <strong>Export all</strong> keeps the files
            encrypted.
          </li>
          <li>
            <b>Import the ZIP below.</b> Leave it zipped. Check the newest slot’s date and story percentage
            before choosing <strong>Apply progress</strong>.
          </li>
        </ol>
        <p>
          Keep the ZIP private. You can leave the originals on the console and skip the Upload screen.{' '}
          <a
            href="https://github.com/earthonion/GarlicTransfer#download-saves"
            target="_blank"
            rel="noreferrer"
          >
            Pairing and download help
          </a>
        </p>
      </div>
      <div className="dialog-foot">
        <button className="primary" onClick={importSave}>
          <FileUp size={16} /> Choose decrypted ZIP
        </button>
      </div>
    </Dialog>
  )
}
