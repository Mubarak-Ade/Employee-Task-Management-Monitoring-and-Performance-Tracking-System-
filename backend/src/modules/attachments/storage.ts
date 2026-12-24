import { createReadStream } from "node:fs";
import { access, mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Readable } from "node:stream";
import { env } from "../../app/config/env.js";

export interface FileStorage {
  putObject(input: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<void>;
  getSignedUrl(key: string, expiresInSeconds: number): Promise<string>;
  getObjectStream?(key: string): Promise<Readable>;
  deleteObject(key: string): Promise<void>;
}

export const DEFAULT_UPLOAD_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export function getAllowedUploadMimeTypes(): Set<string> {
  return new Set(
    env.UPLOAD_ALLOWED_MIME_TYPES.split(",")
      .map((value) => value.trim().toLowerCase())
      .filter((value) => value.length > 0),
  );
}

export class LocalFileStorage implements FileStorage {
  readonly driver = "local" as const;
  private readonly rootDir: string;

  constructor(rootDir = env.UPLOAD_DIR) {
    this.rootDir = path.resolve(rootDir);
  }

  private resolveKey(key: string): string {
    if (!key.trim() || path.isAbsolute(key)) {
      throw new Error("Invalid storage key");
    }

    const target = path.resolve(this.rootDir, key);
    const relative = path.relative(this.rootDir, target);
    if (
      relative.length === 0 ||
      relative.startsWith("..") ||
      path.isAbsolute(relative)
    ) {
      throw new Error("Invalid storage key");
    }

    return target;
  }

  async putObject(input: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<void> {
    const target = this.resolveKey(input.key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, input.body);
  }

  async getSignedUrl(
    _key: string,
    _expiresInSeconds: number,
  ): Promise<string> {
    throw new Error(
      "Local storage does not issue public signed URLs; use the authenticated download stream",
    );
  }

  async getObjectStream(key: string): Promise<Readable> {
    const target = this.resolveKey(key);
    await access(target);
    return createReadStream(target);
  }

  async deleteObject(key: string): Promise<void> {
    const target = this.resolveKey(key);
    try {
      await unlink(target);
    } catch (error) {
      if (
        error instanceof Error &&
        "code" in error &&
        (error as NodeJS.ErrnoException).code === "ENOENT"
      ) {
        return;
      }
      throw error;
    }
  }
}

export function createFileStorage(driver = env.STORAGE_DRIVER): FileStorage {
  if (driver === "local") {
    return new LocalFileStorage();
  }

  throw new Error(
    "STORAGE_DRIVER=s3 is not available in this build; configure a production S3 storage adapter",
  );
}

let sharedStorage: FileStorage | null = null;

export function getFileStorage(): FileStorage {
  if (!sharedStorage) {
    sharedStorage = createFileStorage();
  }

  return sharedStorage;
}

export function setFileStorageForTests(storage: FileStorage | null): void {
  sharedStorage = storage;
}
