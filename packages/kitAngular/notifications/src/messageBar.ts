import { Subject, type Observable } from "rxjs";

/** A message shown, as Material's snackbar gives it. */
export interface Message {
  afterDismissed(): Observable<unknown>;
  onAction(): Observable<void>;
  dismiss(): void;
}

/** What shows the messages: Material's snackbar, or `plainMessageBar`. */
export interface MessageBar {
  open(
    message: string,
    action: string | undefined,
    config: MessageConfig,
  ): Message;
}

export interface MessageConfig {
  politeness: "polite" | "assertive";
  /** In ms; without it, it stays. */
  duration?: number;
  panelClass?: string[];
}

const boxStyle = `position: fixed; inset: auto 0 16px; z-index: 2000;
  box-sizing: border-box; width: fit-content; max-width: min(600px, calc(100vw - 32px));
  margin-inline: auto; padding: 4px 8px 4px 16px; border: 0; border-radius: 4px;
  display: flex; align-items: center; gap: 8px;
  font: var(--mat-sys-body-medium, 14px/20px sans-serif);
  box-shadow: 0 3px 8px rgb(0 0 0 / 40%);`;
const colors = {
  polite: `background: var(--mat-sys-inverse-surface, #313033);
    color: var(--mat-sys-inverse-on-surface, #f4eff4);`,
  assertive: `background: var(--mat-sys-error-container, #ffdad6);
    color: var(--mat-sys-on-error-container, #410002);`,
};
const buttonStyle = `min-width: 48px; min-height: 48px; padding: 0 12px;
  border: 0; background: none; color: inherit; cursor: pointer;
  font: inherit; font-weight: 500; text-decoration: underline;`;

/**
 * The messages with no library, for when Material's snackbar can't load:
 * one at a time, at the bottom of the screen and over the dialogs, read out
 * by a screen reader, with a button for the action.
 */
export const plainMessageBar = (
  document: Document,
): MessageBar & { remove: () => void } => {
  // There before any message is, as a screen reader needs. A dialog hides
  // the rest of the page from it, but for what has an `aria-live`
  const region = (role: string, politeness: string) => {
    const element = document.createElement("div");
    element.setAttribute("role", role);
    element.setAttribute("aria-live", politeness);
    document.body.append(element);
    return element;
  };
  const regions = {
    polite: region("status", "polite"),
    assertive: region("alert", "assertive"),
  };
  let shown: Message | null = null;

  return {
    open: (message, action, { politeness, duration, panelClass }) => {
      const dismissed = new Subject<void>();
      const picked = new Subject<void>();
      const box = document.createElement("div");
      box.className = panelClass?.join(" ") ?? "";
      box.style.cssText = boxStyle + colors[politeness];
      const text = document.createElement("span");
      text.style.cssText = "flex: 1; padding: 10px 8px 10px 0;";
      text.textContent = message;
      box.append(text);

      let timer: ReturnType<typeof setTimeout> | undefined;
      const ref: Message = {
        afterDismissed: () => dismissed.asObservable(),
        onAction: () => picked.asObservable(),
        dismiss: () => {
          if (!box.isConnected) return;
          clearTimeout(timer);
          box.remove();
          dismissed.next();
          dismissed.complete();
        },
      };
      if (action) {
        const button = document.createElement("button");
        button.type = "button";
        button.style.cssText = buttonStyle;
        button.textContent = action;
        button.addEventListener("click", () => {
          picked.next();
          picked.complete();
          ref.dismiss();
        });
        box.append(button);
      }

      const previous = shown;
      shown = ref;
      regions[politeness].append(box);
      // In the browser's top layer, where Material's dialogs are
      if ("showPopover" in box) {
        box.popover = "manual";
        box.showPopover();
      }
      previous?.dismiss();
      if (duration) timer = setTimeout(ref.dismiss, duration);
      return ref;
    },
    remove: () => {
      shown?.dismiss();
      Object.values(regions).forEach((element) => {
        element.remove();
      });
    },
  };
};
