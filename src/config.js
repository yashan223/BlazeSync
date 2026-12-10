import { stat } from "node:fs/promises";
import path from "node:path";

const targetsByMode = {
  backblaze: ["backblaze"],
  r2: ["r2"],
  both: ["backblaze", "r2"],
};

export async function loadConfig() {
  const mode = process.env.UPLOAD_TARGET ?? "backblaze";
  const selectedTargets = targetsByMode[mode];

  if (!selectedTargets) {
    throw new Error("UPLOAD_TARGET must be backblaze, r2, or both");
  }

  const requiredEnv = ["LOCAL_DIR"];
  if (selectedTargets.includes("backblaze")) {
    requiredEnv.push("B2_BUCKET", "B2_REGION", "B2_KEY_ID", "B2_APPLICATION_KEY");
  }
  if (selectedTargets.includes("r2")) {
    requiredEnv.push("R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY");
  }

  const missingEnv = requiredEnv.filter((name) => !process.env[name]?.trim());
  if (missingEnv.length > 0) {
    throw new Error(`Missing required environment variables: ${missingEnv.join(", ")}`);
  }

  const localDir = path.resolve(process.env.LOCAL_DIR);
  const localDirStat = await stat(localDir);
  if (!localDirStat.isDirectory()) {
    throw new Error(`LOCAL_DIR is not a directory: ${localDir}`);
  }

  const targets = [];

  if (selectedTargets.includes("backblaze")) {
    targets.push({
      name: "Backblaze B2",
      bucket: process.env.B2_BUCKET,
      prefix: process.env.B2_PREFIX ?? "",
      region: process.env.B2_REGION,
      endpoint: `https://s3.${process.env.B2_REGION}.backblazeb2.com`,
      accessKeyId: process.env.B2_KEY_ID,
      secretAccessKey: process.env.B2_APPLICATION_KEY,
    });
  }

  if (selectedTargets.includes("r2")) {
    targets.push({
      name: "Cloudflare R2",
      bucket: process.env.R2_BUCKET,
      prefix: process.env.R2_PREFIX ?? "",
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    });
  }

  return { localDir, targets };
}
