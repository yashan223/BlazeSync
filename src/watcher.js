import path from "node:path";
import { watch } from "chokidar";

export async function startWatcher(localDir, queueUpload) {
  const watcher = watch(localDir, {
    ignoreInitial: true,
    followSymlinks: false,
    awaitWriteFinish: {
      stabilityThreshold: 1500,
      pollInterval: 250,
    },
  });

  function handleFile(filePath) {
    void queueUpload(filePath).catch((error) => {
      console.error(`Failed to upload ${path.relative(localDir, filePath)}:`, error);
    });
  }

  watcher.on("add", handleFile);
  watcher.on("change", handleFile);
  watcher.on("error", (error) => {
    console.error("File watcher error:", error);
  });

  await new Promise((resolve, reject) => {
    watcher.once("ready", resolve);
    watcher.once("error", reject);
  });

  return watcher;
}
