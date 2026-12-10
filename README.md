# BlazeSync

Upload files from a directory on your Ubuntu VPS to Backblaze B2, Cloudflare R2, or both using their S3-compatible APIs.

## Configure

Copy `.env.example` to `.env`, set `LOCAL_DIR`, and choose `UPLOAD_TARGET`:

- `backblaze`: configure `B2_BUCKET`, `B2_REGION`, `B2_KEY_ID`, and `B2_APPLICATION_KEY`. The application key needs `readFiles` and `writeFiles` access to the bucket.
- `r2`: configure `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY`.
- `both`: configure both credential sets.

Create an R2 API token with object read/write access to the target bucket. Use its Access Key ID and Secret Access Key in the R2 variables; do not use your Cloudflare account API token. The R2 endpoint is generated from the account ID and uses the `auto` signing region. `B2_PREFIX` and `R2_PREFIX` are optional object-key prefixes.

Keep `.env` private; it is excluded from Git.

## Project structure

- `src/sync.js`: application entry point.
- `src/config.js`: validates environment configuration and builds destination settings.
- `src/files.js`: recursively discovers files and maps source paths.
- `src/sync-service.js`: uploads files and queues duplicate watcher events.
- `src/watcher.js`: watches for additions and modifications.
- `src/storage/`: S3-compatible destination upload implementation and target setup.

## Run

Install dependencies and perform a one-time upload:

```sh
npm install
npm run sync
```

For automatic uploads when files are added or modified, run:

```sh
npm run watch
```

The watcher uploads existing files at startup, then uploads new and modified files after writes settle. It does not delete remote objects when local files are removed. It preserves nested paths and replaces matching object keys on upload.

Before uploading, the sync checks the destination object. Files with matching SHA-256 content are skipped; changed content at the same path is uploaded. New uploads store the SHA-256 in object metadata. For older objects without that metadata, the sync downloads and hashes the object once to determine whether its content matches.
