import type { FastifyRequest } from "fastify";
import { describe, expect, it, vi } from "vitest";
import { FPF } from "../application/monads.js";
import { HttpError } from "./httpError.js";
import { readUpload } from "./upload.js";

// A request whose `file()` answers what @fastify/multipart would
const requestWith = (file: () => Promise<unknown>): FastifyRequest =>
  FPF.unsafeCoerce({ file: vi.fn(file) });

describe("readUpload", () => {
  it("Should read the file with the text fields sent before it", async () => {
    // Arrange: a field, a list of fields, and the file part itself
    const request = requestWith(() =>
      Promise.resolve({
        fields: {
          note: { type: "field", fieldname: "note", value: "Proforma" },
          tags: [{ type: "field", fieldname: "tags", value: 7 }, undefined],
          file: { type: "file", fieldname: "file" },
        },
        filename: "proforma.pdf",
        toBuffer: () => Promise.resolve(Buffer.from("%PDF")),
        file: { truncated: false },
      }),
    );
    // Act
    const upload = await readUpload(request, 1024);
    // Assert
    expect(upload).toEqual({
      fields: { note: "Proforma", tags: "7" },
      name: "proforma.pdf",
      body: Buffer.from("%PDF"),
      truncated: false,
    });
    expect(request.file).toHaveBeenCalledWith({
      limits: { fileSize: 1024, files: 1, fields: 10 },
      throwFileSizeLimit: false,
    });
  });

  it("Should refuse a request that isn't multipart, or has no file", async () => {
    await expect(
      readUpload(
        requestWith(() => Promise.reject(new Error("not multipart"))),
        1024,
      ),
    ).rejects.toThrow(HttpError);
    await expect(
      readUpload(
        requestWith(() => Promise.resolve(undefined)),
        1024,
      ),
    ).rejects.toThrow(HttpError);
  });

  it("Should refuse a request without a file in the app's words", async () => {
    await expect(
      readUpload(
        requestWith(() => Promise.resolve(undefined)),
        1024,
        "Send a file.",
      ),
    ).rejects.toMatchObject({ status: 422, body: { message: "Send a file." } });
  });
});
