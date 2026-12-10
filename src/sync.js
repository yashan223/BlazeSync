import "dotenv/config";
import { loadConfig } from "./config.js";
import { createSyncService } from "./sync-service.js";
import { startWatcher } from "./watcher.js";
import { createUploadTargets } from "./storage/targets.js";

const config = await loadConfig();
const syncService = createSyncService(config, createUploadTargets(config));
const watchMode = process.argv.includes("--watch");

if (watchMode) {
  await startWatcher(config.localDir, syncService.queueUpload);
}

const uploadedCount = await syncService.syncExistingFiles(watchMode);
const targetNames = config.targets.map(({ name }) => name).join(" and ");

console.log(`Initial sync complete: ${uploadedCount} file(s) uploaded to ${targetNames}.`);
if (watchMode) {
  console.log(`Watching ${config.localDir} for new or modified files.`);
}
