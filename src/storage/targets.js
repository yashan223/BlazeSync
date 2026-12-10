import { createS3CompatibleUploader } from "./s3-compatible.js";

export function createUploadTargets(config) {
  return config.targets.map((target) => ({
    name: target.name,
    upload: createS3CompatibleUploader(target),
  }));
}
