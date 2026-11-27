# Drag Upload for Foundry VTT 14

Drag Upload lets you drop an image or video straight onto a scene and decide what Foundry should make from it. You do not have to switch to the Token, Notes, or Tile controls first. The same choice window appears wherever you drop the file on the canvas.

## What happens when you drop a file?

For an image or video, Drag Upload asks what you want to create:

- **Image / Tile** places it on the scene as a Tile.
- **NPC** creates an NPC Actor and places its Token at the drop point.
- **Actor** creates a regular Actor and places its Token at the drop point. If your game system has several possible Actor types, Drag Upload lets you choose the one you need.

The module checks your game system's registered Actor types. It uses the system's NPC type when it can identify one. If the system calls NPCs something else, it offers the available types rather than guessing.

Audio files are handled separately: dropping an audio file creates an Ambient Sound at that location. There is no extra dialog for audio.

You can also drag a direct link to an image or video from a web browser, as long as the URL points to an actual supported file.

## Handy drop keys

- Hold **Shift** to place the Tile or Token without snapping it to the grid.
- Hold **Alt** to create the Tile, Token, or Ambient Sound as hidden.
- Hold **Ctrl** on Windows/Linux, or **Cmd** on macOS, to place a Tile at the scene's foreground elevation.

## Installation

1. Download the ZIP file and close Foundry VTT.
2. Open your Foundry user-data folder, then open `Data/modules`.
3. Extract the ZIP there. You should end up with a folder named `dragupload` containing `module.json` and `dragupload.js`.
4. Start Foundry, open your world, and enable **Drag Upload** under **Manage Modules**.
5. Open **Configure Settings → Module Settings → Drag Upload** to check the upload destination and folder. You only need to set an S3 bucket when you use S3 storage.

If you already have an older copy installed, disable it before enabling this version. Both versions use the same module ID, so they should not be enabled together.

## Upload location and permissions

By default, uploaded files are saved under `dragupload/uploaded` in Foundry's data storage. The module creates separate folders for Tokens, Tiles, and Ambient Sounds as needed. You can change the destination and folder in the module settings.

Creating an Actor and Token requires the relevant permissions in your world. Uploading a file from your computer also requires file-upload permission. A direct web URL is used as-is; Foundry and the people viewing the scene must be able to reach that URL.

## Compatibility notes

This version has been adapted for Foundry VTT 14. It uses the V14 dialog and document APIs, and it does not rely on the active canvas layer to decide what a dropped image becomes.

The module has been checked for JavaScript syntax and package structure, but it has not been run inside a live Foundry VTT 14 world. Please try it in a copy of your world or make a backup before using it in a game. Game systems can define their own Actor types and permissions, so those parts should be tested with the system you use.

## Original project and licence

This module is based on [FoundryVTT-Drag-Upload by Amir Arad](https://github.com/amir-arad/FoundryVTT-Drag-Upload/), with code originating from the earlier project by Cody Swendrowski.

It is distributed under the **GNU General Public License v3.0 or later**. See the `LICENSE` file for the full licence text.

<img width="3440" height="1440" alt="grafik" src="https://github.com/user-attachments/assets/bf960d5d-397e-44d6-8488-1312e1b9027a" />

