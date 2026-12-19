import type { ErrorCode } from "@elvis8899/kit-routes";
import { throwError } from "rxjs";
import { expect, type Mock } from "vitest";

/** An edit form as `expectStaysWhenRefused` tries it. */
export interface RefusedEdit {
  /** What its route answers: `api.fn("PUT books/:id")`. */
  put: Pick<Mock, "mockReturnValue" | "mock">;
  /** Saves the form, already changed. */
  save: () => void;
  /** Where the API's message shows (the app's `ErrorNotifier`). */
  notify: { errorMessage: Mock };
  /** What closes the form, when something does. */
  close?: Mock;
  /** The fingerprint of the record the form opened. */
  editFingerprint: string;
  /** What the app's edits are refused with (kit-server's `editGuard`). */
  code: ErrorCode;
}

/**
 * An edit form whose record someone else changed meanwhile: its save is
 * refused as the API does (kit-server's `editGuard`), and it must have sent
 * the fingerprint it opened with, stayed open with what was typed and shown
 * the API's message.
 *
 *   expectStaysWhenRefused({
 *     put: update,
 *     save: () => spectator.click("button[name='save']"),
 *     notify,
 *     close,
 *     editFingerprint: book.editFingerprint,
 *     code: "edit.changedMeanwhile",
 *   });
 */
export const expectStaysWhenRefused = ({
  put,
  save,
  notify,
  close,
  editFingerprint,
  code,
}: RefusedEdit): void => {
  const message = "Changed meanwhile";
  put.mockReturnValue(
    throwError(() => ({ code, changedMeanwhile: true, message })),
  );
  save();
  expect(put.mock.lastCall?.[0]).toMatchObject({ query: { editFingerprint } });
  if (close) expect(close).not.toHaveBeenCalled();
  expect(notify.errorMessage).toHaveBeenCalledExactlyOnceWith(message);
};
