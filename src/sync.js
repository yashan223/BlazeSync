import "dotenv/config";
import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { watch } from "chokidar";

const requiredEnv = [
  "LOCAL_DIR",
  "B2_BUCKET",
  "B2_REGION",
  "B2_KEY_ID",
  "B2_APPLICATION_KEY",
];

const missingEnv = requiredEnv.filter((name) => !process.env[name]);
if (missingEnv.length > 0) {
  throw new Error(`Missing required environment variables: ${missingEnv.join(", ")}`);
}

const localDir = path.resolve(process.env.LOCAL_DIR);
const bucket = process.env.B2_BUCKET;
const prefix = (process.env.B2_PREFIX ?? "").replace(/^\/+|\/+$/g, "");

const rootStat = await stat(localDir);
if (!rootStat.isDirectory()) {
  throw new Error(`LOCAL_DIR is not a directory: ${localDir}`);
}

const client = new S3Client({
  region: process.env.B2_REGION,
  endpoint: `https://s3.${process.env.B2_REGION}.backblazeb2.com`,
  credentials: {
    accessKeyId: process.env.B2_KEY_ID,
    secretAccessKey: process.env.B2_APPLICATION_KEY,
  },
});

async function* walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      yield* walk(fullPath);
    } else if (entry.isFile()) {
      yield fullPath;
    }
  }
}

async function uploadFile(filePath) {
  const relativePath = path.relative(localDir, filePath).split(path.sep).join("/");
  const key = [prefix, relativePath].filter(Boolean).join("/");
  const fileStat = await stat(filePath);

  await new Upload({
    client,
    params: {
      Bucket: bucket,
      Key: key,
      Body: createReadStream(filePath),
      ContentLength: fileStat.size,
    },
  }).done();

  console.log(`Uploaded ${relativePath}`);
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
    console.error(`Failed to upload ${path.relative(localDir, filePath)}:`, error);
  });
}

let watcher;
if (watchMode) {
  watcher = watch(localDir, {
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
for await (const filePath of walk(localDir)) {
  if (watchMode) {
    await queueUpload(filePath);
  } else {
    await uploadFile(filePath);
  }
  uploadedCount += 1;
}

console.log(`Initial sync complete: ${uploadedCount} file(s) uploaded to ${bucket}.`);
if (watchMode) {
  console.log(`Watching ${localDir} for new or modified files.`);
}
