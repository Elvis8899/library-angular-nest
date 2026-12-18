// A browser may still be reading the URL after the click: Safari fails on
// one freed at once, and a tab opened with it has yet to load it
const freeAfterMs = 60_000;

const handOver = (blob: Blob, prepare: (link: HTMLAnchorElement) => void) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.rel = "noopener";
  prepare(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, freeAfterMs);
};

/** Hands the browser a file to save under this name: one downloaded
 * (`api.download`), or made here (`new Blob([text], { type })`). */
export const saveFile = (blob: Blob, name: string): void => {
  handOver(blob, (link) => {
    link.download = name;
  });
};

/** Opens a file in another tab, as the browser shows its type (a PDF, an
 * image). */
export const openFile = (blob: Blob): void => {
  handOver(blob, (link) => {
    link.target = "_blank";
  });
};
