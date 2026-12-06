import { NotificationService } from "@app/services/notification.service";
import { TranslationKey } from "@app/shared/i18n/translations/translationKey";
import { Logger, reportError } from "@elvis8899/kit-angular";
import { Observer } from "rxjs";

// A failed request logged and shown (reportError) and a load that fails as
// null (orNull) are @elvis8899/kit-angular's

/** What a list subscribes a change to one of its rows with: once it's done,
 * the message (with its params) and the list's reload; a failure reported. */
export const afterChange =
  (log: Logger, notify: NotificationService, reload: () => void) =>
  (
    message: TranslationKey,
    params?: Record<string, unknown>,
  ): Partial<Observer<unknown>> => ({
    next: () => {
      notify.success(message, params);
      reload();
    },
    error: reportError(log, notify),
  });
