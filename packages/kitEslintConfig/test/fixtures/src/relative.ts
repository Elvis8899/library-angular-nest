import { trimmed } from "./goodName.js";

export const twice = (value: string): string => trimmed(trimmed(value));
