import { catchSavedFiles } from "./savedFiles";

describe("catchSavedFiles", () => {
  const save = (content: Blob | MediaSource, name: string) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(content);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  it("Should hold the last file handed to the browser", () => {
    const files = catchSavedFiles();
    const blob = new Blob(["b"]);
    save(new Blob(["a"]), "a.txt");
    save(blob, "b.txt");
    expect(files.saved()).toEqual({ name: "b.txt", blob });
  });

  it("Should fail when no file was", () => {
    const files = catchSavedFiles();
    save({} as MediaSource, "video");
    expect(() => files.saved()).toThrow("No file was handed to the browser");
  });
});
