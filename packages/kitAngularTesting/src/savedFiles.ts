import { onTestFinished, vi } from "vitest";

/** A file the browser was handed to save. */
export interface SavedFile {
  name: string;
  blob: Blob;
}

/**
 * Catches the files handed to the browser (kit-angular's `saveFile`, or a
 * link of the app's own to an object URL) until the test ends: `saved()` is
 * the last one, and fails when there's none.
 *
 *   const files = catchSavedFiles();
 *   spectator.click("button.export");
 *   expect(files.saved().name).toBe("itens.xlsx");
 */
export const catchSavedFiles = (): { saved: () => SavedFile } => {
  let blob: Blob | undefined;
  let last: SavedFile | undefined;
  const spies = [
    vi.spyOn(URL, "createObjectURL").mockImplementation((made) => {
      blob = made instanceof Blob ? made : undefined;
      return "blob:saved";
    }),
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined),
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      if (blob) last = { name: this.download, blob };
    }),
  ];
  onTestFinished(() => {
    spies.forEach((spy) => {
      spy.mockRestore();
    });
  });
  return {
    saved: () => {
      if (!last) throw new Error("No file was handed to the browser");
      return last;
    },
  };
};
