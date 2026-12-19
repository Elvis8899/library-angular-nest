import { DOCUMENT } from "@angular/common";
import {
  DestroyRef,
  EnvironmentProviders,
  inject,
  Injectable,
  Injector,
  makeEnvironmentProviders,
} from "@angular/core";
import type { TextKey, TextParams } from "@elvis8899/kit-angular";
import { ErrorNotifier, Logger, Notifier } from "@elvis8899/kit-angular";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { TranslateService } from "@ngx-translate/core";
import {
  fromEvent,
  merge,
  Observable,
  Subject,
  switchMap,
  take,
  takeUntil,
  timer,
} from "rxjs";
import {
  plainMessageBar,
  type Message,
  type MessageBar,
  type MessageConfig,
} from "./messageBar";
import { SNACK_BAR_CHUNK } from "./snackBarChunk";

const log = new Logger("NotificationService");

const successDuration = 4000;
// Counted from the person's next touch, click or key, so an error, or a
// success with an action, that came while they looked away still waits for
// them
const errorDuration = 8000;

interface PersistentMessage {
  key: TextKey;
  action: TextKey;
  picked: Subject<void>;
}

/**
 * Short messages in a Material snackbar, at the bottom of the screen, one
 * at a time: a new one replaces the last. `provideNotifications()` makes it
 * where the kit's pieces show theirs.
 *
 * The snackbar isn't in the first bundle: it loads as the service starts,
 * and a message asked for before then shows once it has. When it can't load
 * (no connection, a new deploy), a plain bar shows the messages in its
 * place: a browser never asks again for a chunk that failed, until the page
 * reloads.
 */
@Injectable({ providedIn: "root" })
export class NotificationService extends Notifier {
  private readonly _chunk = inject(SNACK_BAR_CHUNK);
  private readonly _injector = inject(Injector);
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _translate = inject(TranslateService);
  private readonly _document = inject(DOCUMENT);
  private readonly _texts = injectKitTexts();

  private _bar: MessageBar | null = null;
  private _persistent: PersistentMessage | null = null;
  // Which message is the newest, and whether it's still showing: Material
  // dismisses the previous one while opening the next
  private _lastId = 0;
  private _showing = false;

  /** Settles once messages show as they're asked for: a spec awaits it. */
  readonly ready: Promise<void> = this._load();

  /** Says something was done; it goes by itself. */
  success(key: TextKey, params?: TextParams): void {
    this._open(this._text(key, params), undefined, {
      duration: successDuration,
      politeness: "polite",
      panelClass: ["notification-success"],
    });
  }

  /**
   * A success with what may come next ("Saved": "See it"). It stays as an
   * error does, so there's time to reach its button. Shows when subscribed
   * to, emits once, when the action is picked, and closes when unsubscribed
   * from (the screen that offers it left).
   */
  successWithAction(
    key: TextKey,
    action: TextKey,
    params?: TextParams,
  ): Observable<void> {
    return new Observable((subscriber) =>
      this._open(
        this._text(key, params),
        this._text(action),
        {
          politeness: "polite",
          panelClass: ["notification-success", "notification-action"],
        },
        (ref) => {
          this._closeOnceSeen(ref);
          ref.onAction().subscribe(subscriber);
        },
      ),
    );
  }

  error(key: TextKey, params?: TextParams): void {
    this.errorMessage(this._text(key, params));
  }

  /** An error whose text is already translated, like the API's errors. It
   * stays until the person does something, and 8 seconds more. */
  errorMessage(message: string): void {
    this._open(
      message,
      this._text(this._texts.close),
      { politeness: "assertive", panelClass: ["notification-error"] },
      (ref) => {
        this._closeOnceSeen(ref);
      },
    );
  }

  // Closes it a while after the person does something
  private _closeOnceSeen(ref: Message): void {
    // Captured, so a handler that stops the event doesn't hide it
    merge(
      fromEvent(this._document, "pointerdown", { capture: true }),
      fromEvent(this._document, "keydown", { capture: true }),
    )
      .pipe(
        take(1),
        switchMap(() => timer(errorDuration)),
        takeUntil(ref.afterDismissed()),
      )
      .subscribe(() => {
        ref.dismiss();
      });
  }

  /**
   * A message that stays until its action is picked ("A new version is
   * available": "Update"). Others show over it, and it comes back once they
   * close; one already showing isn't cut short. Emits once, when the action
   * is picked.
   */
  persistent(key: TextKey, action: TextKey): Observable<void> {
    const message = { key, action, picked: new Subject<void>() };
    this._persistent = message;
    if (!this._showing) this._showPersistent(message);
    return message.picked.asObservable();
  }

  private _showPersistent({ key, action, picked }: PersistentMessage): void {
    this._open(
      this._text(key),
      this._text(action),
      { politeness: "polite" },
      (ref) => {
        ref.onAction().subscribe(() => {
          this._persistent = null;
          picked.next();
          picked.complete();
        });
      },
    );
  }

  // Answers what closes it, shown yet or not
  private _open(
    message: string,
    action: string | undefined,
    config: MessageConfig,
    opened?: (ref: Message) => void,
  ): () => void {
    const id = ++this._lastId;
    this._showing = true;
    let shown: Message | undefined;
    let closed = false;
    const onClosed = () => {
      closed = true;
      // Replaced by a newer message, which brings the persistent one back
      // when it closes
      if (id !== this._lastId) return;
      this._showing = false;
      // Material dismisses its snackbars when the injector goes (a test's
      // teardown), and couldn't open another
      if (this._persistent && !this._destroyRef.destroyed)
        this._showPersistent(this._persistent);
    };
    const show = (bar: MessageBar) => {
      shown = bar.open(message, action, config);
      shown.afterDismissed().subscribe(onClosed);
      opened?.(shown);
    };
    if (this._bar) show(this._bar);
    else
      void this.ready.then(() => {
        // A newer message came while the snackbar loaded: it shows instead.
        // With no bar the app is gone
        if (id === this._lastId && !closed && this._bar) show(this._bar);
      });
    return () => {
      if (shown) shown.dismiss();
      else onClosed();
    };
  }

  private async _load(): Promise<void> {
    let bar: () => MessageBar;
    try {
      const snackBar = await this._chunk();
      bar = () => this._injector.get(snackBar);
    } catch (error) {
      log.error("The snackbar didn't load: a plain one shows", error);
      bar = () => {
        const plain = plainMessageBar(this._document);
        this._destroyRef.onDestroy(plain.remove);
        return plain;
      };
    }
    // The app may be gone by now (a spec's teardown), and Material can't
    // open one once it is
    if (this._destroyRef.destroyed) return;
    this._bar = bar();
    this._destroyRef.onDestroy(() => (this._bar = null));
  }

  private _text(key: string, params?: TextParams): string {
    return this._translate.instant(key, params) as string;
  }
}

/** Makes `NotificationService` where the kit's saves, loads and screens show
 * their messages (`ErrorNotifier`, `Notifier`): in the app's config and its
 * specs' setup. */
export const provideNotifications = (): EnvironmentProviders =>
  makeEnvironmentProviders([
    { provide: Notifier, useExisting: NotificationService },
    { provide: ErrorNotifier, useExisting: NotificationService },
  ]);
