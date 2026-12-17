# Leonida Atlas guide

[Open the map](https://steez-47.github.io/better-interactive-vi/) · [Project overview](../README.md)

## Get a decrypted ZIP with GarlicTransfer

You can use a standard PS5 and a PC on the same network. [GarlicTransfer](https://github.com/earthonion/GarlicTransfer#readme) is a separate desktop tool. Its [remote option](https://github.com/earthonion/GarlicTransfer/blob/v0.4.28/electron/index.html#L705-L739) connects to a GarlicSaves volunteer console for decryption, so you do not need a jailbroken PS5 of your own. **The save leaves your PC for this step.** Leonida Atlas only needs the resulting ZIP and reads it in your browser. If you prefer to avoid remote processing, you can track finds manually.

1. **Prepare the console.** Save your game, close GTA VI and leave your PS5 on the home screen. GarlicTransfer calls for current PS5 system software. Connect the console and PC to the same network using Wi-Fi or Ethernet.
2. **Authorize the desktop app.** Get the [official GarlicTransfer release](https://github.com/earthonion/GarlicTransfer/releases/latest) for your PC. Under **Settings → Oracle**, enable the remote option and select **Authorize this installation**. Sign in to [GarlicSaves](https://garlicsaves.com/), verify the code matches and approve the request. The [hosted queue](https://garlictransfer.com/#faq) can be busy or temporarily closed.
3. **Connect to your own PS5.** In **Console**, choose **Find PlayStations** and select your console. Follow the [pairing prompts](https://github.com/earthonion/GarlicTransfer#download-saves) for your profile. If requested, the numeric account ID is different from your online name. Keep account details and authorization codes private.
4. **Copy the whole game’s saves.** In **Download**, choose **Browse Console Saves**. If the app asks, briefly press the console’s power button and release it at the first beep. Select all Grand Theft Auto VI saves for your user and choose **Download selected**. Wait for completion, then finish the download session as prompted. These copies are still encrypted.
5. **Export every slot.** In **Library**, open the menu beside the **Grand Theft Auto VI** game title. Choose **Decrypt all and export** and save the ZIP to your PC. [GarlicTransfer’s game and file menus](https://github.com/earthonion/GarlicTransfer/blob/v0.4.28/electron/my_saves.js#L666-L749) have similar names. **Decrypt and export** on an individual file includes only that slot. **Export all** keeps the original encryption.
6. **Check the ZIP in Atlas.** Drop it onto the map without unzipping it. Look for the slot count, in-game date, story percentage and **Newest** badge before applying. If only one slot appears and you expected several, repeat step 5 from the game title and check you chose the new ZIP.

Keep your original saves on the console and keep the export private. You can skip all editing, deletion and upload steps.

## Import progress in the browser

1. Choose **Import save**, or drop an exported decrypted ZIP, one or more SARC slots, or `memory.dat` onto the map. A full export is best when a few containers need coordinates from earlier saves.
2. The newest valid slot is selected using its in-game save time. Slot numbers, ZIP ordering, file dates and percentages do not decide which slot wins. An older or undated slot is labelled. Identical duplicate files with the same name appear once.
3. Expand **Collectible cards**, **WAiNK locations** or **Other progress** for the breakdown. **Compare saves** lists differences for entries that both saves can identify. Changing the comparison leaves the active slot and checklist untouched.
4. **Add ticks only** keeps existing checks. **Sync with save** replaces ticks that the selected save can confirm or rule out. This can clear manual ticks for supported entries. Unmatched items, personal pins and routes stay in place.
5. Check the change preview, then choose **Apply progress**. You can undo the import immediately. Use **Settings & data → Export map backup** before switching browsers, renaming the local HTML or clearing browser data. You can drop the resulting JSON back onto the map.

Encrypted PS5 backups and disk images cannot be scanned. The reader accepts decrypted JSAV v3 story data. It validates the directory and relevant section structures, skips invalid slots when good ones remain, and reports the skipped files. The limits are 32 MB per slot, 32 eligible slots and 128 MB of extracted save data per archive, 40 inputs and 256 MB per batch.

## Map controls and routes

- Click a layer name to expand it, a count to browse its checklist, or a checkbox to toggle its pins. The checklist sorts by distance to the map center and can filter by set, item or area. A spot is a physical marker. Several spots can award the same collectible and share a single tick.
- Press `/` to search. Open a marker to see its location, available hints and photos, the save evidence, and manual progress controls. Each spot has its own icon, even when other spots are close. Hover to see the icon and name at a larger size. A line connects a displaced icon to its exact location. A mint check indicates a found item, and a numbered badge shows its place on your route.
- **Middle-click a marker** to mark it found or clear its checkmark without opening its details. Use **Undo** to reverse either change.
- Scroll over a point or pinch to zoom continuously. The **+** and **−** controls zoom around the visible part of the map. Double-click to zoom in, or hold Shift and double-click to zoom out. When the map has keyboard focus, **+** and **−** work too. The controls honor your system’s reduced-motion preference.
- Under **Exploration**, enable **Cocaine Flamingos** to see the pink flamingos. Use the eye button to isolate a layer. The default layers show gold cards and WAiNK locations. Some WAiNK categories share artwork. Icons shrink as you zoom into a street. Select a spot up close to see its exact position marked by a white dot. Crowded island overviews also use smaller icons to keep the map readable.
- Under **Progress**, inspect your collection, vehicle and animal compendium entries, and region discovery flags. A compendium entry may link to possible spawn locations. It cannot prove where you found something.
- Use the crosshair to return to the saved position. Right-click the map or use the pin button to add a personal note. Add individual stops to a route or select **Add 5 nearest remaining**. The latter selects remaining items from active layers by straight-line proximity, excluding duplicates. The route follows the bundled directed road graph where possible. Dashed sections are estimates that can cross obstacles or water.
- Switch between **Night**, **Day** and **Roads**. Night and Day keep the previous image visible during zoom and sharpen it when detail arrives. The closest zoom magnifies the highest available resolution. If a tile fails, the map keeps a lower-resolution image or shows roads in that area. Use **Retry imagery** to try again. The map also retries when the browser reconnects.
- Roads, routes, the core location catalogue and the scanner work offline. Imagery, location photos and wildlife coordinates use external map servers. The personal copy caches icons and, when available, a checked overview of the night map. The public copy loads icons on demand and uses built-in symbols offline.

## What the scanner can establish

| Area              | Evidence and limits                                                                                                                                                                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Collectible cards | 480 distinct IDs across 18 sets. Both active character pockets, counts and turn-ins are cross-checked against collectible flags. Copies are counted separately from distinct cards. The scanner compares pickups with the game counter.                                         |
| WAiNK             | 108 individually mapped entries across landmarks, curiosities, sculptures, Peewees billboards and No Flusher tags. Only item records identify a location.                                                                                                                       |
| Exploration       | Flamingos, reading material, magazine collections, art, book swaps, playlists, meteorites, doubloons, underwater discoveries and more use per-item IDs.                                                                                                                         |
| Kenton            | The seven relic sets use all 41 distinct relics. Del Ocio uses four separate coin records totaling ten. Discovering the wreck alone does not finish the digs.                                                                                                                   |
| Watches           | The collection total covers all 34 watches. Direct matches can tick locations. Two possible Novak matches need both a collectible record and the matching wardrobe item. You can review these on the map and decide whether to check them.                                      |
| SCOOP             | Door or loot state plus a unique 3D position, a matching prior object, or a known layout. An earlier slot may supply a missing position only if campaign, exact 64-bit object ID and layout agree. Old records can expire. A tick does not certify every item inside was taken. |
| Activities        | Supported stunts, hoops, meditations, robberies, some races, drone courses, operations and objectives use their own statistics or flags. A partial total never fills in unknown locations.                                                                                      |

The in-game story and overall percentages are separate from the map checklist. Unsupported markers remain available for manual tracking. Area labels are based on nearby district names.

## Personal builds and command-line scanning

After running `npm ci` in a [local checkout](../README.md#run-from-source), use `npm run personal -- "/path/to/export.zip"` and open `.local/Leonida-Atlas.html` directly in your browser. This is a snapshot of your progress at build time. It contains a private progress summary, cached marker icons and, when available, the low-zoom night imagery. Keep it private.

On Linux, run `npm start` from the project whenever you put a new export in `~/Documents`. This reads the supported files again, builds the personal copy and requests that your default browser open it. Nothing watches the folder in the background.

| Command                                                 | Result                                                                |
| ------------------------------------------------------- | --------------------------------------------------------------------- |
| `npm run personal`                                      | Refresh the local HTML using the most recent slot in Documents        |
| `npm run personal -- "/path/to/export.zip"`             | Build from a particular export, or pass several paths together        |
| `npm run scan`                                          | Print the available slots and the newest slot’s totals                |
| `npm run scan -- --items "/path/to/export.zip"`         | List the detected items and sources                                   |
| `npm run --silent scan -- --json "/path/to/export.zip"` | Write all parsed reports to standard output. Keep this output private |
| `npm run build`                                         | Make a clean `dist/index.html` with no save included                  |
| `npm run dev`                                           | Start the unseeded development version on localhost                   |

The automatic picker looks only at the top level of `~/Documents` for `SARC####`, `memory.dat` and decrypted GTA VI ZIPs named like `Grand_Theft_Auto_VI_PPSA12345_dec.zip`. For a different filename or directory, pass the full path to each file. You can add `--no-overview` after `npm run personal --` to skip caching the night map.
