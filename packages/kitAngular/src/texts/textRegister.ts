/**
 * The keys of the app's texts, which it registers once by declaration
 * merging, as it does its routes (`ApiRegister`):
 *
 *   declare module "@elvis8899/kit-angular" {
 *     interface TextRegister {
 *       key: TranslationKey;
 *     }
 *   }
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- merged into
export interface TextRegister {}

/** A key of the app's texts (`TextRegister`), what every input that takes a
 * text takes; any string until the app registers its own. */
export type TextKey = TextRegister extends { key: infer Key extends string }
  ? Key
  : string;

/** What a text's placeholders take. */
export type TextParams = Record<string, unknown>;
