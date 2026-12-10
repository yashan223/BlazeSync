import { createReadStream } from "node:fs";
import { S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

export function createS3CompatibleUploader(config) {
  const client = new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  const prefix = config.prefix.replace(/^\/+|\/+$/g, "");

  return async function uploadFile(filePath, relativePath, size) {
    const key = [prefix, relativePath].filter(Boolean).join("/");

    await new Upload({
      client,
      params: {
        Bucket: config.bucket,
        Key: key,
        Body: createReadStream(filePath),
        ContentLength: size,
      },
    }).done();
  };
}
