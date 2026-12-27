import { v2 as cloudinary } from "cloudinary";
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

export interface CloudinaryStorageConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function resolveCloudinaryStorageConfig(): CloudinaryStorageConfig {
  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME.trim(),
    apiKey: env.CLOUDINARY_API_KEY.trim(),
    apiSecret: env.CLOUDINARY_API_SECRET.trim(),
  };
}

export interface CloudinaryUploadStream {
  end(chunk?: Buffer): void;
}

export type CloudinaryUploadCallback = (
  error: unknown,
  result?: { public_id?: string },
) => void;

export interface CloudinaryClient {
  uploader: {
    upload_stream(
      options: Record<string, unknown>,
      callback: CloudinaryUploadCallback,
    ): CloudinaryUploadStream;
    destroy(
      publicId: string,
      options: Record<string, unknown>,
    ): Promise<unknown>;
  };
  utils: {
    private_download_url(
      publicId: string,
      format: string,
      options: Record<string, unknown>,
    ): string;
  };
}

export class CloudinaryFileStorage implements FileStorage {
  readonly driver = "cloudinary" as const;
  private readonly config: CloudinaryStorageConfig;
  private readonly client: CloudinaryClient;

  constructor(
    config: CloudinaryStorageConfig = resolveCloudinaryStorageConfig(),
    client: CloudinaryClient = cloudinary as unknown as CloudinaryClient,
  ) {
    const missing = (
      ["cloudName", "apiKey", "apiSecret"] as const
    ).filter((key) => config[key].trim().length === 0);

    if (missing.length > 0) {
      throw new Error(
        `Cloudinary storage requires ${missing.join(", ")} to be configured`,
      );
    }

    this.config = {
      cloudName: config.cloudName.trim(),
      apiKey: config.apiKey.trim(),
      apiSecret: config.apiSecret.trim(),
    };
    this.client = client;
  }

  private parseKey(key: string): { publicId: string; format: string } {
    const publicId = key.trim();
    if (
      publicId.length === 0 ||
      publicId.startsWith("/") ||
      publicId.endsWith("/") ||
      publicId.split("/").some((part) => part === "." || part === "..")
    ) {
      throw new Error("Invalid storage key");
    }

    const baseName = publicId.slice(publicId.lastIndexOf("/") + 1);
    const dot = baseName.lastIndexOf(".");
    if (dot <= 0 || dot === baseName.length - 1) {
      throw new Error(
        "Cloudinary storage keys must include a file extension",
      );
    }

    const format = baseName.slice(dot + 1).toLowerCase();
    if (!/^[a-z0-9]+$/.test(format)) {
      throw new Error(
        "Cloudinary storage keys must include a file extension",
      );
    }

    return { publicId, format };
  }

  private get authOptions(): Record<string, unknown> {
    return {
      cloud_name: this.config.cloudName,
      api_key: this.config.apiKey,
      api_secret: this.config.apiSecret,
    };
  }

  async putObject(input: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<void> {
    const { publicId } = this.parseKey(input.key);
    const fileName = publicId.slice(publicId.lastIndexOf("/") + 1);

    await new Promise<void>((resolve, reject) => {
      const uploadStream = this.client.uploader.upload_stream(
        {
          ...this.authOptions,
          resource_type: "raw",
          type: "authenticated",
          public_id: publicId,
          overwrite: false,
          filename: fileName,
        },
        (error, result) => {
          if (error) {
            reject(error instanceof Error ? error : new Error(String(error)));
            return;
          }
          if (!result?.public_id) {
            reject(new Error("Cloudinary upload did not return a public ID"));
            return;
          }
          if (result.public_id !== publicId) {
            reject(
              new Error(
                `Cloudinary uploaded unexpected public ID "${result.public_id}"`,
              ),
            );
            return;
          }
          resolve();
        },
      );
      uploadStream.end(input.body);
    });
  }

  async getSignedUrl(
    key: string,
    expiresInSeconds: number,
  ): Promise<string> {
    const { publicId, format } = this.parseKey(key);
    const expiresAt =
      Math.floor(Date.now() / 1000) + Math.max(1, Math.floor(expiresInSeconds));

    const downloadOptions = {
      ...this.authOptions,
      resource_type: "raw",
      type: "authenticated",
      expires_at: expiresAt,
      attachment: true,
    };

    return this.client.utils.private_download_url(
      publicId,
      format,
      downloadOptions,
    );
  }

  async deleteObject(key: string): Promise<void> {
    const { publicId } = this.parseKey(key);
    const result = await this.client.uploader.destroy(publicId, {
      ...this.authOptions,
      resource_type: "raw",
      type: "authenticated",
      invalidate: true,
    });
    const status =
      result && typeof result === "object" && "result" in result
        ? (result as { result?: unknown }).result
        : undefined;
    if (status === "error") {
      throw new Error("Cloudinary failed to delete attachment");
    }
  }
}

export function createFileStorage(
  driver = env.STORAGE_DRIVER,
  cloudinaryConfig?: CloudinaryStorageConfig,
): FileStorage {
  if (driver === "local") {
    return new LocalFileStorage();
  }

  if (driver === "cloudinary") {
    return new CloudinaryFileStorage(
      cloudinaryConfig ?? resolveCloudinaryStorageConfig(),
    );
  }

  throw new Error(`Unsupported storage driver: ${driver}`);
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
