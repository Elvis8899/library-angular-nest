import { catchSavedFiles } from "@elvis8899/kit-angular-testing";
import { openFile, saveFile } from "./saveFile";

describe("saveFile and openFile", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("Should hand the browser the file under its name", () => {
    // Arrange
    const files = catchSavedFiles();
    const blob = new Blob(["a;b"], { type: "text/csv" });
    // Act
    saveFile(blob, "itens.csv");
    // Assert
    expect(files.saved()).toEqual({ name: "itens.csv", blob });
  });

  it("Should keep the file's address a while, as the browser may still read it", () => {
    // Arrange
    catchSavedFiles();
    // Act
    saveFile(new Blob(["x"]), "x.txt");
    // Assert
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:saved");
  });

  it("Should open the file in another tab, with no name to save it under", () => {
    // Arrange
    catchSavedFiles();
    const clicked: HTMLAnchorElement[] = [];
    vi.mocked(HTMLAnchorElement.prototype.click).mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this);
    });
    // Act
    openFile(new Blob(["%PDF"], { type: "application/pdf" }));
    // Assert
    expect(clicked).toHaveLength(1);
    expect(clicked[0]).toMatchObject({
      target: "_blank",
      rel: "noopener",
      download: "",
    });
  });
});
