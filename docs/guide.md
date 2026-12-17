# Leonida Atlas guide

[Open the map](https://steez-47.github.io/better-interactive-vi/) · [Project overview](../README.md)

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
- Switch between **Night**, **Day** and **Roads**. Roads, routes, the core location catalogue and the scanner work offline. Day imagery, high-resolution night tiles, location photos and wildlife coordinates use external map servers. The personal copy caches the map icons for offline use. The unseeded copy loads them as needed and uses built-in symbols if the server is unreachable. The personal overview uses a pinned, checked range of the public night archive. If it cannot be cached, the street network remains available.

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
