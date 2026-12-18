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
