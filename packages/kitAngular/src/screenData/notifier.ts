import type { TextKey, TextParams } from "../texts/textRegister";
import { ErrorNotifier } from "../utils/saving";

/**
 * Where a screen's messages go, the done ones too: the app's notifications,
 * which are its `ErrorNotifier` as well:
 *
 *   { provide: Notifier, useExisting: NotificationService },
 *   { provide: ErrorNotifier, useExisting: NotificationService },
 */
export abstract class Notifier extends ErrorNotifier {
  /** Shows that something was done, by its text's key. */
  abstract success(message: TextKey, params?: TextParams): void;
}
