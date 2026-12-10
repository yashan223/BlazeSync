# BlazeSync

Watch a local directory on an Ubuntu VPS and upload new or modified files to Backblaze B2, Google Drive, or both. Relative paths are preserved in each destination.

## Backblaze B2

Set `UPLOAD_TARGET=backblaze` and configure `B2_BUCKET`, `B2_REGION`, `B2_KEY_ID`, and `B2_APPLICATION_KEY`.

## Google Drive Shared Drive

1. Enable the Google Drive API in a Google Cloud project.
2. Create a service account and download its JSON key. Store the key outside this project (for example, `/etc/blazesync/google-service-account.json`) and restrict its permissions.
3. Add the service account's email to the Shared Drive with permission to create and update content.
4. Set `GOOGLE_APPLICATION_CREDENTIALS` to the JSON key path and `GOOGLE_DRIVE_FOLDER_ID` to the destination folder ID. The folder ID is the value after `/folders/` in its Drive URL.
5. To upload to both destinations, set `UPLOAD_TARGET=both` and configure both sets of credentials. Use `UPLOAD_TARGET=google-drive` to upload only to Drive.

The uploader creates missing folders and preserves the source's nested structure under the configured Drive folder. Files with the same name in the same destination folder are updated; ambiguous duplicate names cause an error rather than overwriting an arbitrary file.

## Run

Install dependencies and perform a one-time upload:

```sh
npm install
npm run sync
```

For ongoing uploads on the VPS, run under a process manager such as PM2:

```sh
pm2 start npm --name blazesync -- run watch
pm2 save
```

The watcher uploads existing files at startup, then uploads additions and modifications after writes settle. It does not delete remote files when local files are removed. Backblaze buckets set to keep all versions will retain old versions when a file is replaced.
