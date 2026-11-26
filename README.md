# Drag Upload (Get Over Here!) — Foundry VTT v14 port

This is a Foundry Virtual Tabletop v14 compatibility port of the public **FoundryVTT-Drag-Upload** module by Cody Swendrowski and Amir Arad.

## Features

Drop a supported file from your computer, or drag a direct HTTP(S) file URL, onto the active Foundry canvas:

- **Audio file** (`mp3`, `wav`, `ogg`, `flac`, and other extensions recognised by Foundry): creates an Ambient Sound.
- **Image or video on the Token layer**: asks which Actor type to create, then creates an Actor and Token. The `Token without Actor` option creates a standalone Token.
- **Image or video on the Notes layer**: creates a Journal Entry with an image page and places a Note pin.
- **Image or video on other canvas layers**: creates a Tile using the original image/video dimensions, scaled to the scene grid.

## Drop modifiers

- **Shift**: do not snap the created object to the grid.
- **Alt**: create the object hidden.
- **Ctrl** (Windows/Linux) or **Cmd** (macOS): place a Tile at the scene's foreground elevation. Foundry v14 no longer has the old separate Foreground Tile layer.

Only the first file is used when multiple files are dropped at once, matching the original module's behaviour.

## Installation

1. Stop or close Foundry VTT.
2. Unzip this archive into your Foundry user-data `Data/modules` directory.
3. Confirm that the extracted folder is named `dragupload` and contains `module.json` and `dragupload.js` directly inside it.
4. Start Foundry VTT v14, open **Setup → Add-on Modules**, and enable **Drag Upload (Get Over Here!) — Foundry VTT v14** in your world.
5. In **Configure Settings → Module Settings → Drag Upload**, check the upload destination and upload folder. For S3, set the bucket name.

An existing install of the original module should be disabled before enabling this port. Do not keep both modules enabled at the same time because they share the same module ID and settings namespace.

## Permissions and storage

Users need the relevant Foundry permissions to create Tiles, Tokens, Actors, Journal Entries, Notes, or Ambient Sounds. Uploading local files also requires file-upload permission. External URL drops do not upload a local copy; the URL is referenced directly and must be accessible to Foundry clients.

Supported storage destinations are Foundry's `data` source and S3. The original Forge-specific source is retained when The Forge is detected, but Forge-hosted behaviour has not been tested as part of this port.

## Important compatibility notes

- The old Foundry `DragDrop` / private `canvas._onDrop` interception has been replaced by narrowly scoped DOM listeners. The listeners only take over recognised external files and direct HTTP(S) file URLs; Foundry's internal drag/drop payloads are left to Foundry.
- Tiles use the v14 `texture.src` and `elevation` data fields. The old `overhead` flag and separate background/foreground layer switching are not used.
- Journal images are stored as `JournalEntryPage` image pages and Notes reference the page via `pageId`.
- Actor type choices come from the active system's Actor data models.

## Verification status

The JavaScript was syntax-checked with Node.js and the manifest was checked as valid JSON. This archive has **not** been executed inside a live Foundry VTT v14 world. Test it in a duplicate world or backup first, particularly with your game system and storage provider. Please check the browser console after the first test drop if your system has non-standard Actor types or custom permissions.

## Original project

https://github.com/amir-arad/FoundryVTT-Drag-Upload/

## License

GPL-3.0-or-later. See `LICENSE`.
