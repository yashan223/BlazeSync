import { createReadStream } from "node:fs";
import path from "node:path";
import { google } from "googleapis";

const folderMimeType = "application/vnd.google-apps.folder";
const driveScope = "https://www.googleapis.com/auth/drive";

function escapeQueryValue(value) {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export async function createGoogleDriveUploader(config) {
  const auth = new google.auth.GoogleAuth({
    keyFile: config.googleCredentialsPath,
    scopes: [driveScope],
  });
  const drive = google.drive({ version: "v3", auth });

  const rootResponse = await drive.files.get({
    fileId: config.googleDriveFolderId,
    fields: "id,mimeType,driveId,trashed",
    supportsAllDrives: true,
  });
  const rootFolder = rootResponse.data;

  if (rootFolder.trashed || rootFolder.mimeType !== folderMimeType) {
    throw new Error("GOOGLE_DRIVE_FOLDER_ID must identify an accessible folder");
  }
  if (!rootFolder.driveId) {
    throw new Error("GOOGLE_DRIVE_FOLDER_ID must be inside a Shared Drive");
  }

  const driveId = rootFolder.driveId;
  const folderCache = new Map();
  const fileCache = new Map();

  async function findByName(parentId, name) {
    const files = [];
    let pageToken;

    do {
      const response = await drive.files.list({
        q: `'${escapeQueryValue(parentId)}' in parents and name = '${escapeQueryValue(name)}' and trashed = false`,
        corpora: "drive",
        driveId,
        includeItemsFromAllDrives: true,
        supportsAllDrives: true,
        fields: "nextPageToken,files(id,name,mimeType)",
        pageSize: 100,
        pageToken,
      });

      files.push(...(response.data.files ?? []));
      pageToken = response.data.nextPageToken ?? undefined;
    } while (pageToken);

    return files;
  }

  async function ensureFolderPath(relativeDirectory) {
    if (!relativeDirectory || relativeDirectory === ".") {
      return config.googleDriveFolderId;
    }

    let parentId = config.googleDriveFolderId;
    for (const name of relativeDirectory.split("/")) {
      const cacheKey = `${parentId}\0${name}`;
      let folderPromise = folderCache.get(cacheKey);

      if (!folderPromise) {
        folderPromise = (async () => {
          const matches = (await findByName(parentId, name)).filter(
            (file) => file.mimeType === folderMimeType,
          );
          if (matches.length > 1) {
            throw new Error(`Multiple Google Drive folders named "${name}" exist in the same parent`);
          }
          if (matches.length === 1) {
            return matches[0].id;
          }

          const response = await drive.files.create({
            requestBody: {
              name,
              mimeType: folderMimeType,
              parents: [parentId],
            },
            fields: "id",
            supportsAllDrives: true,
          });
          return response.data.id;
        })();
        folderCache.set(cacheKey, folderPromise);
      }

      parentId = await folderPromise;
    }

    return parentId;
  }

  return async function uploadToGoogleDrive(filePath, relativePath) {
    const parsedPath = path.posix.parse(relativePath);
    const parentId = await ensureFolderPath(parsedPath.dir);
    const cacheKey = `${parentId}\0${parsedPath.base}`;
    let fileId = fileCache.get(cacheKey);

    if (!fileId) {
      const matches = (await findByName(parentId, parsedPath.base)).filter(
        (file) => file.mimeType !== folderMimeType,
      );
      if (matches.length > 1) {
        throw new Error(
          `Multiple Google Drive files named "${parsedPath.base}" exist in the destination folder`,
        );
      }

      fileId = matches[0]?.id;
    }

    const media = {
      mimeType: "application/octet-stream",
      body: createReadStream(filePath),
    };

    if (fileId) {
      await drive.files.update({
        fileId,
        media,
        fields: "id",
        supportsAllDrives: true,
      });
    } else {
      const response = await drive.files.create({
        requestBody: {
          name: parsedPath.base,
          parents: [parentId],
        },
        media,
        fields: "id",
        supportsAllDrives: true,
      });
      fileId = response.data.id;
    }

    fileCache.set(cacheKey, fileId);
  };
}
