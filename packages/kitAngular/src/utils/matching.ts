// No accents, case or extra spaces: "  JOÃO   silva " is "joao silva"
const searchKey = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** The values that contain what was typed, ignoring accents, case and extra
 * spaces, the value itself left out. */
export const matching = (
  values: readonly string[],
  typed: string,
): string[] => {
  const key = searchKey(typed);
  return values.filter((value) => {
    const valueKey = searchKey(value);
    return valueKey.includes(key) && valueKey !== key;
  });
};

/**
 * A list's search: whether the texts hold every word typed, each word in any
 * of them, ignoring accents, case and spaces ("jose silva" finds "José da
 * Silva"); blank finds everything.
 */
export const matchesWords = (
  typed: string,
  ...texts: readonly (string | number | null | undefined)[]
): boolean => {
  // join writes null and undefined as "", and a word has no space, so it
  // never spans two texts
  const key = searchKey(texts.join(" "));
  return searchKey(typed)
    .split(" ")
    .every((word) => key.includes(word));
};
