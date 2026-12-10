import { stat } from "node:fs/promises";
import { getRelativePath, walkFiles } from "./files.js";

export function createSyncService(config, uploaders) {
  const pendingUploads = new Map();

  async function uploadFile(filePath) {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) {
      return;
    }

    const relativePath = getRelativePath(config.localDir, filePath);
    for (const uploader of uploaders) {
      const uploaded = await uploader.upload(filePath, relativePath, fileStat.size);
      console.log(
        `${uploaded ? "Uploaded" : "Skipped unchanged"} ${relativePath} ${uploaded ? "to" : "in"} ${uploader.name}`,
      );
    }
  }

  function queueUpload(filePath) {
    const previous = pendingUploads.get(filePath) ?? Promise.resolve();
    const current = previous
      .catch(() => {})
      .then(() => uploadFile(filePath))
      .finally(() => {
        if (pendingUploads.get(filePath) === current) {
          pendingUploads.delete(filePath);
        }
      });

    pendingUploads.set(filePath, current);
    return current;
  }

  async function syncExistingFiles(useQueue) {
    let uploadedCount = 0;
    for await (const filePath of walkFiles(config.localDir)) {
      if (useQueue) {
        await queueUpload(filePath);
      } else {
        await uploadFile(filePath);
      }
      uploadedCount += 1;
    }
    return uploadedCount;
  }

  return { queueUpload, syncExistingFiles };
}
