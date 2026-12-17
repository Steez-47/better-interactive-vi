# Leonida Atlas

**[Open the interactive GTA VI map](https://steez-47.github.io/better-interactive-vi/)** · [Map guide](docs/guide.md) · [Run from source](#run-from-source)

Find collectibles across Leonida, mark what you’ve found and plan a route to what’s left. You can use the map immediately without an account or a save. If you have a decrypted PS5 story save, the optional scanner reads it in your browser and previews the changes before you apply them.

[![Leonida Atlas in Night mode with collectible cards and WAiNK markers around downtown Vice City](assets/preview.jpg)](https://steez-47.github.io/better-interactive-vi/)

## Plan a run

1. **Choose your layers.** Start with 480 collectible cards and 108 WAiNK locations, or browse 16,528 spots across 590 layers. Press `/` to search by name or area.
2. **Track your finds.** Open a marker for hints, photos and the **Mark found** button. Middle-click to toggle a marker quickly. Choose **Remaining** to hide completed items.
3. **Build a route.** Add individual stops or choose **Route → Add 5 nearest remaining**. The map follows roads where possible and draws dashed lines for estimated sections. Add pins and notes for places you want to revisit.

## Import a PS5 save

**[Get a decrypted ZIP with GarlicTransfer](docs/guide.md#get-a-decrypted-zip-with-garlictransfer)** or open **Save guide** beside **Import save** on the map. A standard PS5 can use GarlicTransfer’s remote option, which sends the save to a GarlicSaves volunteer console for decryption. The map itself reads the resulting file locally.

For a complete export, download all GTA VI saves for your profile. In GarlicTransfer’s **Library**, open the menu on the **Grand Theft Auto VI** game row and choose **Decrypt all and export**. An individual save’s menu gives you just that slot.

Choose **Import PS5 save** or drop a decrypted ZIP, `SARC####` file or `memory.dat` onto the map. The scanner supports **decrypted JSAV v3 story saves**. Encrypted console backups and disk images are unsupported.

The scanner selects the newest slot by its in-game timestamp. Compare slots, review the preview and choose **Add ticks only** to keep manual checks. **Sync with save** can clear checks for items the save can rule out. You can undo either import. [See which items the scanner can identify](docs/guide.md#what-the-scanner-can-establish).

## Privacy and offline use

- **Atlas scans files locally.** The scanner reads your saves without uploading or editing them. The browser stores a progress summary, checklist, saved position, settings, pins and route locally.
- **Back up your progress** in **Settings & data → Export map backup** before clearing browser data or moving between the website, a downloaded copy or another browser. Restore the JSON through Settings or drop it onto the map.
- **Download the offline map** from **Settings & data** on the website. Open the HTML file directly in a browser. It starts with an empty checklist. The street network, route planner, location catalogue and save scanner work offline.
- **Online imagery** comes from external map servers. Day and Night tiles, marker icons, photos and wildlife requests can reveal which areas or items you view. The map keeps the clearest available image while you zoom and fills gaps with roads when needed. Select **Retry imagery** to reload missing detail.

If you [report a problem](https://github.com/Steez-47/better-interactive-vi/issues), include the browser, steps and error message. Keep saves, private HTML files, scan reports and backups out of public issues.

## Run from source

Use Node.js 22.12 or newer and npm. The location data and road network are included in the repository.

```sh
git clone https://github.com/Steez-47/better-interactive-vi.git
cd better-interactive-vi
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm run build` to type-check the project and create a portable `dist/index.html` with no embedded progress. The [personal build and command-line scanner](docs/guide.md#personal-builds-and-command-line-scanning) are optional. The personal build writes private progress to `.local/Leonida-Atlas.html`.

### Tests and publishing

```sh
npm test
npx playwright install chromium firefox webkit
npm run test:browsers
```

Tests use synthetic saves. Use `npm run test:ui` for Chromium alone. The [GitHub Pages workflow](.github/workflows/pages.yml) runs the unit tests and builds the site on pushes to public `main`. Only the verified HTML and the link preview image go to Pages.

The committed catalogue can be refreshed with Python 3.10+ using `npm run catalog -- --refresh`. Use `npm run catalog -- --icons-only --refresh` to update icon assignments for the installed catalogue. The importer reads public data and extracts literal ID and styling tables. It never runs downloaded code or reads player saves. Review catalogue changes before replacing a working build.

## Data and credits

This is an independent map and scanner. [Jeanropke’s GTAVIMap](https://jeanropke.github.io/GTAVIMap/) provides published location data, marker icons and their color assignments, map identifiers, guides, road geometry and imagery endpoints. Its About panel covers reuse of data and source code. The application uses the data and implements its own interface, scanner and routing. Game content and imagery belong to Rockstar Games and Take-Two Interactive.

- [GTA 6 Hash Database](https://github.com/NotHGM/gta6-hash-database) supplies names and supporting item, stat and compendium research. Its [license](notices/hash-database-LICENSE.txt) is included.
- Based on Save Garage by NotHGM (https://github.com/NotHGM/save-garage). This credit applies to the numerical card lookup. See the [notice](notices/save-garage-NOTICE.txt), [license](notices/save-garage-LICENSE.txt) and [in-game card name reports](https://github.com/NotHGM/save-garage/issues/403). This project is independent of Save Garage.
- Reference guides helped cross-check [Kenton’s dive sites](https://gta6vcity.com/en/guides/gta6-kenton-shipwrecks/) and [watch variants](https://gta.guide/gta-6/guides/luxury-watches). Watch suggestions remain manual because the association is indirect.
- [Runtime and font licenses](notices/runtime-licenses.txt) cover the bundled libraries, Lucide interface icons and fonts.
