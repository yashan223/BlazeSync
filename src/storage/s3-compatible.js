import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

async function hashStream(stream) {
  const hash = createHash("sha256");
  for await (const chunk of stream) {
    hash.update(chunk);
  }
  return hash.digest("hex");
}

function isMissingObject(error) {
  return (
    error.name === "NotFound" ||
    error.name === "NoSuchKey" ||
    error.$metadata?.httpStatusCode === 404
  );
}

export function createS3CompatibleUploader(config, dependencies = {}) {
  const client =
    dependencies.client ??
    new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  const uploadObject =
    dependencies.uploadObject ??
    ((params) => new Upload({ client, params }).done());
  const prefix = config.prefix.replace(/^\/+|\/+$/g, "");

  return async function uploadFile(filePath, relativePath, size) {
    const key = [prefix, relativePath].filter(Boolean).join("/");
    const localHash = await hashStream(createReadStream(filePath));
    let remoteObject;

    try {
      remoteObject = await client.send(
        new HeadObjectCommand({
          Bucket: config.bucket,
          Key: key,
        }),
      );
    } catch (error) {
      if (!isMissingObject(error)) {
        throw error;
      }
    }

    if (remoteObject && remoteObject.ContentLength === size) {
      if (remoteObject.Metadata?.sha256 === localHash) {
        return false;
      }

      if (!remoteObject.Metadata?.sha256) {
        try {
          const response = await client.send(
            new GetObjectCommand({
              Bucket: config.bucket,
              Key: key,
            }),
          );
          if (!response.Body) {
            throw new Error(`Storage returned an empty body for ${key}`);
          }
          if ((await hashStream(response.Body)) === localHash) {
            return false;
          }
        } catch (error) {
          if (!isMissingObject(error)) {
            throw error;
          }
        }
      }
    }

    await uploadObject({
        Bucket: config.bucket,
        Key: key,
        Body: createReadStream(filePath),
        ContentLength: size,
        Metadata: { sha256: localHash },
      });
    return true;
  };
}
