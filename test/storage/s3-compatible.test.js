import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { createS3CompatibleUploader } from "../../src/storage/s3-compatible.js";

const config = {
  bucket: "test-bucket",
  prefix: "",
  region: "auto",
  endpoint: "https://example.r2.cloudflarestorage.com",
  accessKeyId: "test-key",
  secretAccessKey: "test-secret",
};

async function withLocalFile(t, content) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "blazesync-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));

  const filePath = path.join(directory, "file.txt");
  await writeFile(filePath, content);
  return { directory, filePath };
}

function missingObjectError() {
  return Object.assign(new Error("Object not found"), {
    name: "NotFound",
    $metadata: { httpStatusCode: 404 },
  });
}

test("skips an object with matching SHA-256 metadata", async (t) => {
  const { filePath } = await withLocalFile(t, "same content");
  const sha256 = createHash("sha256").update("same content").digest("hex");
  const commands = [];
  let uploadCount = 0;
  const uploader = createS3CompatibleUploader(config, {
    client: {
      async send(command) {
        commands.push(command);
        assert.ok(command instanceof HeadObjectCommand);
        return { ContentLength: 12, Metadata: { sha256 } };
      },
    },
    async uploadObject() {
      uploadCount += 1;
    },
  });

  assert.equal(await uploader(filePath, "file.txt", 12), false);
  assert.equal(uploadCount, 0);
  assert.equal(commands.length, 1);
});

test("hashes legacy objects without metadata and skips matching content", async (t) => {
  const content = "legacy content";
  const { filePath } = await withLocalFile(t, content);
  let commandCount = 0;
  let uploadCount = 0;
  const uploader = createS3CompatibleUploader(config, {
    client: {
      async send(command) {
        commandCount += 1;
        if (command instanceof HeadObjectCommand) {
          return { ContentLength: Buffer.byteLength(content) };
        }
        assert.ok(command instanceof GetObjectCommand);
        return { Body: Readable.from([Buffer.from(content)]) };
      },
    },
    async uploadObject() {
      uploadCount += 1;
    },
  });

  assert.equal(await uploader(filePath, "file.txt", Buffer.byteLength(content)), false);
  assert.equal(commandCount, 2);
  assert.equal(uploadCount, 0);
});

test("uploads a same-size legacy object when its content differs", async (t) => {
  const localContent = "new data";
  const remoteContent = "old data";
  const { filePath } = await withLocalFile(t, localContent);
  let uploadCount = 0;
  const uploader = createS3CompatibleUploader(config, {
    client: {
      async send(command) {
        if (command instanceof HeadObjectCommand) {
          return { ContentLength: Buffer.byteLength(remoteContent) };
        }
        assert.ok(command instanceof GetObjectCommand);
        return { Body: Readable.from([Buffer.from(remoteContent)]) };
      },
    },
    async uploadObject() {
      uploadCount += 1;
    },
  });

  assert.equal(await uploader(filePath, "file.txt", Buffer.byteLength(localContent)), true);
  assert.equal(uploadCount, 1);
});

test("uploads missing objects and attaches a content fingerprint", async (t) => {
  const content = "new content";
  const { filePath } = await withLocalFile(t, content);
  let uploadParams;
  const uploader = createS3CompatibleUploader(config, {
    client: {
      async send(command) {
        assert.ok(command instanceof HeadObjectCommand);
        throw missingObjectError();
      },
    },
    async uploadObject(params) {
      uploadParams = params;
    },
  });

  assert.equal(await uploader(filePath, "nested/file.txt", Buffer.byteLength(content)), true);
  assert.equal(uploadParams.Key, "nested/file.txt");
  assert.equal(
    uploadParams.Metadata.sha256,
    createHash("sha256").update(content).digest("hex"),
  );
});
