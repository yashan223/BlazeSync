import { createGoogleDriveUploader } from "./storage/google-drive.js";
import { createBackblazeUploader } from "./storage/backblaze.js";
import { loadConfig } from "./config.js";
import { walkFiles, getRelativePath } from "./files.js";
import { watch } from "chokidar";
import path from "node:path";
import { stat } from "node:fs/promises";

const config = await loadConfig();
const uploaders = [];

if (config.targets.includes("backblaze")) {
  uploaders.push({
    name: "Backblaze B2",
    upload: createBackblazeUploader(config),
  });
}

if (config.targets.includes("google-drive")) {
  uploaders.push({
    name: "Google Drive",
    upload: await createGoogleDriveUploader(config),
  });
}

async function uploadFile(filePath) {
  const fileStat = await stat(filePath);
  if (!fileStat.isFile()) {
    return;
  }

  const relativePath = getRelativePath(config.localDir, filePath);
  const failures = [];

  for (const uploader of uploaders) {
    try {
      await uploader.upload(filePath, relativePath);
      console.log(`Uploaded ${relativePath} to ${uploader.name}`);
    } catch (error) {
      failures.push(error);
      console.error(`Failed to upload ${relativePath} to ${uploader.name}:`, error);
    }
  }

  if (failures.length > 0) {
    throw new AggregateError(failures, `Upload failed for ${relativePath}`);
  }
}

const watchMode = process.argv.includes("--watch");
const uploads = new Map();

function queueUpload(filePath) {
  const previous = uploads.get(filePath) ?? Promise.resolve();
  const current = previous
    .catch(() => {})
    .then(() => uploadFile(filePath))
    .finally(() => {
      if (uploads.get(filePath) === current) {
        uploads.delete(filePath);
      }
    });

  uploads.set(filePath, current);
  return current;
}

function handleWatchedFile(filePath) {
  void queueUpload(filePath).catch((error) => {
    console.error(`Watcher upload failed for ${path.relative(config.localDir, filePath)}:`, error);
  });
}

if (watchMode) {
  const watcher = watch(config.localDir, {
    ignoreInitial: true,
    followSymlinks: false,
    awaitWriteFinish: {
      stabilityThreshold: 1500,
      pollInterval: 250,
    },
  });

  watcher.on("add", handleWatchedFile);
  watcher.on("change", handleWatchedFile);
  watcher.on("error", (error) => {
    console.error("File watcher error:", error);
  });

  await new Promise((resolve, reject) => {
    watcher.once("ready", resolve);
    watcher.once("error", reject);
  });
}

let uploadedCount = 0;
for await (const filePath of walkFiles(config.localDir)) {
  if (watchMode) {
    await queueUpload(filePath);
  } else {
    await uploadFile(filePath);
  }
  uploadedCount += 1;
}

console.log(
  `Initial sync complete: ${uploadedCount} file(s) uploaded to ${uploaders
    .map(({ name }) => name)
    .join(" and ")}.`,
);
if (watchMode) {
  console.log(`Watching ${config.localDir} for new or modified files.`);
}
