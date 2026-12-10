import { createReadStream } from "node:fs";
import { S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

export function createBackblazeUploader(config) {
  const client = new S3Client({
    region: config.region,
    endpoint: `https://s3.${config.region}.backblazeb2.com`,
    credentials: {
      accessKeyId: config.keyId,
      secretAccessKey: config.applicationKey,
    },
  });

  return async function uploadToBackblaze(filePath, relativePath) {
    const key = [config.prefix, relativePath].filter(Boolean).join("/");

    await new Upload({
      client,
      params: {
        Bucket: config.bucket,
        Key: key,
        Body: createReadStream(filePath),
      },
    }).done();
  };
}
