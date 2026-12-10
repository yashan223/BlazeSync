# BlazeSync

Upload files from a directory on your Ubuntu VPS to a Backblaze B2 bucket using its S3-compatible API.

## Setup

1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env` and set `LOCAL_DIR`, `B2_BUCKET`, `B2_REGION`, `B2_KEY_ID`, and `B2_APPLICATION_KEY`.
3. Use a Backblaze application key with permission to write files to the destination bucket. Keep `.env` private; it is excluded from Git.
4. Install dependencies and run:

   ```sh
   npm install
   npm run sync
   ```

For automatic uploads when files are added or modified, start the watcher on the VPS:

```sh
npm run watch
```

Keep that process running (for example, under `systemd`) for continuous monitoring. It performs an initial upload, then uploads changed/new files after writes settle. It does not delete remote objects when local files are removed. Backblaze's "Keep all versions" setting retains previous object versions when a file is replaced.

`B2_REGION` is the region shown for the bucket in Backblaze (for example, `us-west-004`). `B2_PREFIX` is optional and places uploaded objects under that key prefix.

Both modes are upload-only: they upload/replace matching object keys and do not delete remote objects or remove local files.
