/*
 * Drag Upload (Get Over Here!) - Foundry VTT v14 port
 * Copyright (c) the original authors; GPL-3.0-or-later.
 */

const MODULE_ID = "dragupload";
const DEFAULT_FOLDER = "dragupload/uploaded";
const SUBFOLDERS = ["tokens", "tiles", "ambient", "journals"];
const ACTORLESS_TYPE = "__dragupload_actorless__";

let boardElement = null;
let dropListener = null;
let dragoverListener = null;

Hooks.once("init", () => {
  registerSettings();
  console.info(`${MODULE_ID} | Foundry VTT v14 port initialised.`);
});

Hooks.once("ready", async () => {
  try {
    await prepareUploadFolders();
  } catch (error) {
    console.warn(`${MODULE_ID} | Could not prepare upload folders. They will be retried on first upload.`, error);
  }
  bindCanvasDrop();
});

function registerSettings() {
  const usingForge = Boolean(globalThis.ForgeVTT?.usingTheForge);

  game.settings.register(MODULE_ID, "fileUploadSource", {
    name: "Upload destination",
    hint: "Where Drag Upload stores files copied from your computer.",
    scope: "world",
    config: !usingForge,
    type: String,
    default: usingForge ? "forgevtt" : "data",
    choices: {
      data: game.i18n.localize("FILES.SourceUser"),
      s3: game.i18n.localize("FILES.SourceS3"),
      ...(usingForge ? { forgevtt: "The Forge" } : {})
    }
  });

  game.settings.register(MODULE_ID, "fileUploadFolder", {
    name: "Upload folder",
    hint: "Folder inside the selected destination, for example dragupload/uploaded.",
    scope: "world",
    config: true,
    type: String,
    default: DEFAULT_FOLDER
  });

  game.settings.register(MODULE_ID, "fileUploadBucket", {
    name: "S3 bucket",
    hint: "Required only when the S3 destination is selected.",
    scope: "world",
    config: true,
    type: String,
    default: FilePicker.S3_BUCKETS?.[0] ?? ""
  });
}

function getUploadSource() {
  return game.settings.get(MODULE_ID, "fileUploadSource") || "data";
}

function getUploadBucket() {
  return game.settings.get(MODULE_ID, "fileUploadBucket") || FilePicker.S3_BUCKETS?.[0] || "";
}

function getUploadRoot() {
  const raw = game.settings.get(MODULE_ID, "fileUploadFolder") || DEFAULT_FOLDER;
  return raw.split("/").map(part => part.trim()).filter(Boolean).join("/");
}

function filePickerOptions() {
  const source = getUploadSource();
  const bucket = getUploadBucket();
  return source === "s3" && bucket ? { bucket } : {};
}

function canUploadFiles() {
  if (game.user?.isGM) return true;
  const permission = CONST.USER_PERMISSIONS?.FILES_UPLOAD;
  if (permission && game.user?.hasPermission?.(permission)) return true;
  return Boolean(game.user?.can?.("FILES_UPLOAD"));
}

async function prepareUploadFolders() {
  const source = getUploadSource();
  if (source === "forgevtt" || !canUploadFiles()) return;

  const root = getUploadRoot();
  if (!root) throw new Error("The upload folder setting is empty.");

  const paths = [];
  for (const part of root.split("/")) {
    paths.push(part);
    await ensureDirectory(source, paths.join("/"));
  }
  for (const child of SUBFOLDERS) {
    await ensureDirectory(source, `${root}/${child}`);
  }
}

async function ensureDirectory(source, path) {
  const options = filePickerOptions();
  try {
    const listing = await FilePicker.browse(source, path, options);
    if (String(listing?.dir || "").includes(path)) return;
  } catch (_error) {
    // The directory may not exist yet. Try to create it below.
  }
  try {
    await FilePicker.createDirectory(source, path, options);
  } catch (error) {
    // A folder may have been created by another user between browse and create.
    try {
      const listing = await FilePicker.browse(source, path, options);
      if (String(listing?.dir || "").includes(path)) return;
    } catch (_retryError) {
      throw error;
    }
  }
}

function bindCanvasDrop() {
  boardElement = document.getElementById("board");
  if (!boardElement) {
    console.warn(`${MODULE_ID} | Foundry canvas board element was not found.`);
    return;
  }

  // Capture only external files and direct file URLs. Foundry's own internal
  // drag/drop payloads are left untouched for the core application to process.
  dragoverListener = event => {
    if (getDroppedFile(event)) event.preventDefault();
  };
  dropListener = async event => {
    const file = getDroppedFile(event);
    if (!file) return;

    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();

    try {
      await handleDroppedFile(event, file);
    } catch (error) {
      console.error(`${MODULE_ID} | Drag-and-drop failed.`, error);
      ui.notifications.error(`Drag Upload: ${error?.message || "Could not process the dropped file."}`);
    }
  };

  boardElement.addEventListener("dragover", dragoverListener, true);
  boardElement.addEventListener("drop", dropListener, true);
  console.info(`${MODULE_ID} | Canvas drag-and-drop is ready.`);
}

function getDroppedFile(event) {
  const transfer = event.dataTransfer;
  if (!transfer) return null;

  if (transfer.files?.length) {
    const file = transfer.files[0];
    return isSupportedFile(file) ? file : null;
  }

  const rawUrl = transfer.getData("text/uri-list") || transfer.getData("text/plain") || transfer.getData("Text");
  if (!rawUrl) return null;

  const url = rawUrl.split(/\r?\n/).find(line => line && !line.startsWith("#"))?.trim();
  if (!url || !/^https?:\/\//i.test(url)) return null;

  let parsed;
  try {
    parsed = new URL(url);
  } catch (_error) {
    return null;
  }

  let filename = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).pop() || "");
  if (!filename.includes(".")) return null;

  // Imgur album drags sometimes expose the low-resolution *_d.webp URL.
  let finalUrl = url;
  if (/imgur\.com/i.test(parsed.hostname) && /_d\.webp$/i.test(filename)) {
    filename = filename.replace(/_d\.webp$/i, ".png");
    finalUrl = url.replace(/_d\.webp(?=[?#]|$)/i, ".png");
  }

  const pseudoFile = { name: filename, type: "", isExternalUrl: true, url: finalUrl };
  return isSupportedFile(pseudoFile) ? pseudoFile : null;
}

function getExtension(name) {
  return String(name || "").split("?")[0].split("#")[0].split(".").pop().toLowerCase();
}

function getConstantExtensions(constant) {
  const value = constant || {};
  return new Set(Object.keys(value).map(key => key.replace(/^\./, "").toLowerCase()));
}

function isSupportedFile(file) {
  const extension = getExtension(file?.name);
  const supported = new Set([
    ...getConstantExtensions(CONST.IMAGE_FILE_EXTENSIONS),
    ...getConstantExtensions(CONST.VIDEO_FILE_EXTENSIONS),
    ...getConstantExtensions(CONST.AUDIO_FILE_EXTENSIONS)
  ]);
  if (supported.has(extension)) return true;

  const mime = String(file?.type || "").toLowerCase();
  return mime.startsWith("image/") || mime.startsWith("video/") || mime.startsWith("audio/");
}

function fileKind(file) {
  const ext = getExtension(file?.name);
  const audioExtensions = getConstantExtensions(CONST.AUDIO_FILE_EXTENSIONS);
  audioExtensions.delete("webm");
  if (audioExtensions.has(ext) || String(file?.type || "").toLowerCase().startsWith("audio/")) return "audio";
  if (getConstantExtensions(CONST.VIDEO_FILE_EXTENSIONS).has(ext) || String(file?.type || "").toLowerCase().startsWith("video/")) return "video";
  return "image";
}

async function handleDroppedFile(event, file) {
  if (!canvas?.scene || !canvas?.stage) {
    ui.notifications.warn("Drag Upload: Open a scene before dropping files onto the canvas.");
    return;
  }

  const kind = fileKind(file);
  const layerName = getActiveLayerName();

  if (kind === "audio") {
    await createAmbientAudio(event, file);
  } else if (layerName.includes("token")) {
    await createActorToken(event, file, kind);
  } else if (layerName.includes("note")) {
    await createJournalPin(event, file, kind);
  } else {
    // V14 no longer has separate background and foreground tile layers.
    // Ctrl/Cmd while dropping places the tile at the scene's foreground elevation.
    await createTile(event, file, kind, Boolean(event.ctrlKey || event.metaKey));
  }
}

function getActiveLayerName() {
  const layer = canvas.activeLayer;
  return `${layer?.constructor?.name || ""} ${layer?.name || ""}`.toLowerCase();
}

async function uploadFile(file, destination) {
  if (file.isExternalUrl) return { path: file.url };
  if (!canUploadFiles()) {
    throw new Error("You do not have permission to upload files. Ask the Game Master to grant file-upload permission.");
  }

  const source = getUploadSource();
  const root = getUploadRoot();
  await ensureDirectory(source, root);
  await ensureDirectory(source, `${root}/${destination}`);

  const uploadBody = source === "s3" && getUploadBucket() ? { bucket: getUploadBucket() } : {};
  const response = await FilePicker.upload(source, `${root}/${destination}`, file, uploadBody, { notify: false });
  const path = response?.path || response?.url;
  if (!path) throw new Error("The file upload did not return a usable file path.");
  return { ...response, path };
}

function getCanvasPoint(event) {
  const canvasElement = boardElement?.querySelector("canvas") || boardElement;
  const rect = canvasElement?.getBoundingClientRect();
  if (!rect || !rect.width || !rect.height) throw new Error("Could not determine the canvas drop position.");

  const rendererScreen = canvas.app?.renderer?.screen;
  const screenX = (event.clientX - rect.left) * (rendererScreen?.width ? rendererScreen.width / rect.width : 1);
  const screenY = (event.clientY - rect.top) * (rendererScreen?.height ? rendererScreen.height / rect.height : 1);
  const point = canvas.stage.toLocal({ x: screenX, y: screenY });
  const data = { x: point.x, y: point.y };

  // Compatibility hook retained for modules which adjusted the old drop position.
  Hooks.callAll("dragDropPositioning", { event, data });
  return data;
}

function snapPoint(point, event) {
  if (event.shiftKey) return { x: point.x, y: point.y };
  const grid = canvas.grid;
  const mode = CONST.GRID_SNAPPING_MODES?.VERTEX ?? CONST.GRID_SNAPPING_MODES?.CENTER;
  if (typeof grid?.getSnappedPoint === "function" && mode !== undefined) {
    const snapped = grid.getSnappedPoint({ x: point.x, y: point.y }, { mode, resolution: 1 });
    if (snapped && Number.isFinite(snapped.x) && Number.isFinite(snapped.y)) return snapped;
  }
  return { x: point.x, y: point.y };
}

function getGridSize() {
  return Number(canvas.grid?.size || canvas.dimensions?.size || 100);
}

function getTextureDimensions(texture) {
  const base = texture?.baseTexture || texture?.source;
  const width = Number(texture?.width || base?.width || texture?.orig?.width || 0);
  const height = Number(texture?.height || base?.height || texture?.orig?.height || 0);
  if (!width || !height) throw new Error("Foundry could not read the dimensions of this image or video.");
  return { width, height };
}

async function loadDroppedTexture(path) {
  const loader = foundry.canvas?.loadTexture;
  if (typeof loader !== "function") throw new Error("This Foundry build does not expose the canvas texture loader.");
  const texture = await loader(path);
  if (!texture) throw new Error("Foundry could not load the dropped image or video.");
  return texture;
}

async function createTile(event, file, kind, foreground) {
  const response = await uploadFile(file, "tiles");
  const texture = await loadDroppedTexture(response.path);
  const natural = getTextureDimensions(texture);
  const gridSize = getGridSize();
  // Preserve the original behaviour: a dropped Tile is sized so one grid
  // unit equals one scene grid square (no user-configurable scale setting).
  const scale = 1;
  const width = natural.width * scale;
  const height = natural.height * scale;
  const point = getCanvasPoint(event);
  const snapped = snapPoint({ x: point.x - width / 2, y: point.y - height / 2 }, event);

  const data = {
    name: file.name,
    texture: { src: response.path },
    x: snapped.x,
    y: snapped.y,
    width,
    height,
    hidden: Boolean(event.altKey),
    elevation: foreground ? Math.max(1, Number(canvas.scene.foregroundElevation) || gridSize) : 0
  };

  if (kind === "video") data.video = { autoplay: true, loop: true, volume: 0 };

  canvas.tiles?.activate?.();
  await canvas.scene.createEmbeddedDocuments("Tile", [data]);
}

async function createAmbientAudio(event, file) {
  const response = await uploadFile(file, "ambient");
  const point = getCanvasPoint(event);
  const data = {
    name: file.name,
    path: response.path,
    x: point.x,
    y: point.y,
    radius: 10,
    easing: true,
    repeat: true,
    volume: 1,
    hidden: Boolean(event.altKey)
  };

  canvas.sounds?.activate?.();
  await canvas.scene.createEmbeddedDocuments("AmbientSound", [data]);
}

async function createJournalPin(event, file, kind) {
  if (!game.user?.can?.("JOURNAL_CREATE") || !game.user?.can?.("NOTE_CREATE")) {
    ui.notifications.warn("Drag Upload: You need permission to create Journal Entries and Notes.");
    return;
  }

  const response = await uploadFile(file, "journals");
  const name = file.name.replace(/\.[^.]+$/, "") || file.name;
  let journal = null;
  try {
    journal = await JournalEntry.implementation.create({
      name,
      pages: [{
        name,
        type: kind === "video" ? "video" : "image",
        src: response.path,
        ...(kind === "video"
          ? { video: { autoplay: false, controls: true, loop: false, volume: 0 } }
          : { image: { caption: name } })
      }]
    });

    const page = journal.pages?.contents?.[0] || journal.pages?.first?.();
    if (!page) throw new Error("The Journal Entry was created, but Foundry did not return its image page.");

    const point = snapPoint(getCanvasPoint(event), event);
    const noteData = {
      entryId: journal.id,
      pageId: page.id,
      x: point.x,
      y: point.y,
      texture: { src: "icons/svg/book.svg" },
      iconSize: 40,
      text: "",
      fontSize: 48,
      textAnchor: CONST.TEXT_ANCHOR_POINTS?.CENTER ?? 1,
      hidden: Boolean(event.altKey)
    };

    canvas.notes?.activate?.();
    await canvas.scene.createEmbeddedDocuments("Note", [noteData]);
  } catch (error) {
    // Avoid leaving an orphan Journal Entry if pin creation fails.
    if (journal) {
      try { await journal.delete(); } catch (cleanupError) {
        console.warn(`${MODULE_ID} | Could not remove an incomplete Journal Entry.`, cleanupError);
      }
    }
    throw error;
  }
}

async function createActorToken(event, file, kind) {
  if (!game.user?.can?.("TOKEN_CREATE")) {
    ui.notifications.warn("Drag Upload: You do not have permission to create Tokens.");
    return;
  }

  const response = await uploadFile(file, "tokens");
  const type = await chooseActorType();
  if (!type) return;

  const point = getCanvasPoint(event);
  const tokenTexture = { src: response.path };
  const tokenName = file.name.replace(/\.[^.]+$/, "") || file.name;
  const tokenImage = kind === "image" ? response.path : (CONFIG.Actor?.defaultToken || "icons/svg/mystery-man.svg");

  if (type === ACTORLESS_TYPE) {
    const gridSize = getGridSize();
    const topLeft = snapPoint({ x: point.x - gridSize / 2, y: point.y - gridSize / 2 }, event);
    const tokenData = {
      name: tokenName,
      x: topLeft.x,
      y: topLeft.y,
      width: 1,
      height: 1,
      actorId: null,
      actorLink: false,
      texture: tokenTexture,
      hidden: Boolean(event.altKey)
    };
    canvas.tokens?.activate?.();
    await canvas.scene.createEmbeddedDocuments("Token", [tokenData]);
    return;
  }

  if (!game.user?.can?.("ACTOR_CREATE")) {
    ui.notifications.warn("Drag Upload: You can create Tokens but do not have permission to create Actors.");
    return;
  }

  const actor = await Actor.implementation.create({
    name: tokenName,
    type,
    img: tokenImage,
    prototypeToken: { texture: tokenTexture }
  });

  try {
    const tokenDocument = await actor.getTokenDocument({ hidden: Boolean(event.altKey) });
    const tokenData = tokenDocument.toObject();
    const gridSize = getGridSize();
    const width = Number(tokenData.width) || 1;
    const height = Number(tokenData.height) || 1;
    const topLeft = snapPoint({
      x: point.x - (width * gridSize) / 2,
      y: point.y - (height * gridSize) / 2
    }, event);

    tokenData.x = topLeft.x;
    tokenData.y = topLeft.y;
    tokenData.hidden = Boolean(event.altKey);
    tokenData.actorId = actor.id;
    tokenData.actorLink = true;
    tokenData.texture = { ...(tokenData.texture || {}), src: response.path };

    canvas.tokens?.activate?.();
    await canvas.scene.createEmbeddedDocuments("Token", [tokenData]);
  } catch (error) {
    // Do not leave an Actor behind if its Token could not be placed.
    try { await actor.delete(); } catch (cleanupError) {
      console.warn(`${MODULE_ID} | Could not remove an Actor whose Token failed to create.`, cleanupError);
    }
    throw error;
  }
}

async function chooseActorType() {
  const configuredTypes = CONFIG.Actor?.dataModels;
  let types = Array.isArray(configuredTypes) ? [...configuredTypes] : Object.keys(configuredTypes || {});
  if (!types.length) {
    const declaredTypes = Actor.implementation?.TYPES;
    types = Array.isArray(declaredTypes) ? [...declaredTypes] : Object.keys(declaredTypes || {});
  }
  const choices = [...new Set(types.filter(Boolean)), ACTORLESS_TYPE];
  if (choices.length === 1) return choices[0];

  const buttons = choices.map(type => ({
    action: type,
    label: type === ACTORLESS_TYPE ? "Token without Actor" : (CONFIG.Actor?.typeLabels?.[type] || type),
    default: type === choices[0]
  }));

  return foundry.applications.api.DialogV2.wait({
    window: { title: "Create Token from dropped file" },
    content: "<p>Choose the Actor type for this Token.</p>",
    buttons,
    rejectClose: false
  });
}
