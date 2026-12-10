import "dotenv/config";
import { stat } from "node:fs/promises";
import path from "node:path";

const targetsByMode = {
  backblaze: ["backblaze"],
  "google-drive": ["google-drive"],
  both: ["backblaze", "google-drive"],
};

export async function loadConfig() {
  const localDirValue = process.env.LOCAL_DIR;
  const mode = process.env.UPLOAD_TARGET ?? "backblaze";
  const targets = targetsByMode[mode];

  if (!localDirValue) {
    throw new Error("Missing required environment variable: LOCAL_DIR");
  }
  if (!targets) {
    throw new Error("UPLOAD_TARGET must be backblaze, google-drive, or both");
  }

  const requiredEnv = [];
  if (targets.includes("backblaze")) {
    requiredEnv.push("B2_BUCKET", "B2_REGION", "B2_KEY_ID", "B2_APPLICATION_KEY");
  }
  if (targets.includes("google-drive")) {
    requiredEnv.push("GOOGLE_APPLICATION_CREDENTIALS", "GOOGLE_DRIVE_FOLDER_ID");
  }

  const missingEnv = requiredEnv.filter((name) => !process.env[name]);
  if (missingEnv.length > 0) {
    throw new Error(`Missing required environment variables: ${missingEnv.join(", ")}`);
  }

  const localDir = path.resolve(localDirValue);
  const localDirStat = await stat(localDir);
  if (!localDirStat.isDirectory()) {
    throw new Error(`LOCAL_DIR is not a directory: ${localDir}`);
  }

  return {
    localDir,
    targets,
    bucket: process.env.B2_BUCKET,
    region: process.env.B2_REGION,
    keyId: process.env.B2_KEY_ID,
    applicationKey: process.env.B2_APPLICATION_KEY,
    prefix: (process.env.B2_PREFIX ?? "").replace(/^\/+|\/+$/g, ""),
    googleCredentialsPath: process.env.GOOGLE_APPLICATION_CREDENTIALS
      ? path.resolve(process.env.GOOGLE_APPLICATION_CREDENTIALS)
      : undefined,
    googleDriveFolderId: process.env.GOOGLE_DRIVE_FOLDER_ID,
  };
}
