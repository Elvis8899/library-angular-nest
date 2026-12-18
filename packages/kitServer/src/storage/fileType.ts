import { O } from "../application/monads.js";

/** The extension of each type of file `fileTypeOf` tells. */
export const fileExtensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
} as const;

/** A type of file told by its bytes: the photos and PDFs, by media type.
 * An app's own enum of them, in its contracts, takes these values. */
export type KnownFileType = keyof typeof fileExtensions;

const startsWith = (body: Buffer, text: string, at = 0) =>
  body.toString("latin1", at, at + text.length) === text;

const signatures: readonly [KnownFileType, (body: Buffer) => boolean][] = [
  ["image/jpeg", (body) => startsWith(body, "\xff\xd8\xff")],
  ["image/png", (body) => startsWith(body, "\x89PNG\r\n\x1a\n")],
  [
    "image/gif",
    (body) => startsWith(body, "GIF87a") || startsWith(body, "GIF89a"),
  ],
  [
    "image/webp",
    (body) => startsWith(body, "RIFF") && startsWith(body, "WEBP", 8),
  ],
  ["application/pdf", (body) => startsWith(body, "%PDF-")],
];

/**
 * The file's type from its first bytes, never from the name or the type
 * the browser sent; none when it's no type known here. What an app takes
 * of them (photos only) is its own filter.
 */
export const fileTypeOf = (body: Buffer): O.Option<KnownFileType> =>
  O.fromNullable(signatures.find(([, matches]) => matches(body))?.[0]);

const maxNameLength = 120;

/**
 * The name a file is shown and downloaded with: without a path or control
 * characters, at most 120 characters, and `<unnamed>.<ext>` when nothing is
 * left.
 */
export const cleanFileName = (
  name: string,
  type: KnownFileType,
  unnamed = "arquivo",
): string =>
  name
    .replace(/^.*[\\/]/, "")
    .replace(/\p{Cc}/gu, "")
    .trim()
    .slice(0, maxNameLength) || `${unnamed}.${fileExtensions[type]}`;
