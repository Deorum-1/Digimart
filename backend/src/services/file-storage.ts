import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export interface StoredFile {
  storageKey: string;
  storageUrl: string;
}

export class LocalPrivateFileStorage {
  constructor(private readonly root: string) {}

  async store(
    ticketId: string,
    originalName: string,
    mimeType: string,
    buffer: Buffer,
  ): Promise<StoredFile> {
    const directory = path.resolve(this.root, ticketId);
    await mkdir(directory, { recursive: true, mode: 0o700 });

    const extension = path.extname(originalName).toLowerCase().slice(0, 10);
    const storageKey = `${ticketId}/${randomUUID()}${extension}`;
    const destination = path.resolve(this.root, storageKey);
    await writeFile(destination, buffer, { mode: 0o600 });

    return {
      storageKey,
      storageUrl: `/api/support/attachments/${storageKey}`,
    };
  }

  async read(storageKey: string): Promise<Buffer> {
    const root = path.resolve(this.root);
    const destination = path.resolve(root, storageKey);
    if (
      destination === root ||
      !destination.startsWith(`${root}${path.sep}`)
    ) {
      throw new Error("INVALID_STORAGE_KEY");
    }
    return readFile(destination);
  }

  async delete(storageKey: string): Promise<void> {
    const root = path.resolve(this.root);
    const destination = path.resolve(root, storageKey);
    if (
      destination === root ||
      !destination.startsWith(`${root}${path.sep}`)
    ) {
      throw new Error("INVALID_STORAGE_KEY");
    }
    await unlink(destination).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

export const privateFileStorage = new LocalPrivateFileStorage(
  process.env.PRIVATE_FILE_STORAGE_ROOT ??
    path.resolve(process.cwd(), "storage", "private"),
);
