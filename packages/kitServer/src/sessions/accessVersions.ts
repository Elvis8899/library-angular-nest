import { FPF, TE } from "../application/monads.js";

/**
 * Where the logins' access versions are read: the app's adapter over its
 * accounts (a column of its users). The app writes them itself, in the
 * same write as the change they follow.
 */
export abstract class AccessVersionStore {
  /** The current access versions of these logins; one that doesn't exist
   * is left out. */
  abstract versionsOf: (
    userIds: readonly string[],
  ) => TE.TaskEither<Error, ReadonlyMap<string, number>>;
}

/**
 * The logins' access versions, which their access tokens carry (`av`), held
 * in memory: every request's check and every socket's handshake ask whether
 * a token's is current, so the store is read only for a login not held or
 * a token that doesn't match.
 *
 * One process only: each write that moves a version must tell this
 * process (`changed`) once it's done, and another process's copy would go
 * on holding the old version, answering its tokens as current.
 */
export class AccessVersions {
  private readonly held = new Map<string, number>();

  constructor(
    private readonly store: AccessVersionStore,
    private readonly announce: (
      userIds: readonly string[],
    ) => TE.TaskEither<Error, void> = () => TE.right(undefined),
  ) {}

  /** Whether a token carrying `version` is the login's current one; never
   * for a login that doesn't exist. */
  isCurrent = (
    userId: string,
    version: number,
  ): TE.TaskEither<Error, boolean> =>
    this.held.get(userId) === version
      ? TE.right(true)
      : FPF.pipe(
          this.hold([userId]),
          TE.map(() => this.held.get(userId) === version),
        );

  /**
   * After a write that moved these logins' access versions (their access
   * changed, their sessions ended, they were deleted): holds the new ones,
   * so older tokens are refused from the next request, then announces it
   * (the sessions' `announce`: the app's event telling their open tabs).
   * None changed, nothing to do.
   */
  changed = (userIds: readonly string[]): TE.TaskEither<Error, void> =>
    userIds.length === 0
      ? TE.right(undefined)
      : FPF.pipe(
          this.hold(userIds),
          TE.chain(() => this.announce(userIds)),
        );

  /** As `changed`, without the announcement: for a change whose own tab
   * gets its new tokens in the answer (a new password). */
  hold = (userIds: readonly string[]): TE.TaskEither<Error, void> =>
    FPF.pipe(
      this.store.versionsOf(userIds),
      TE.map((versions) => {
        for (const userId of userIds) {
          const version = versions.get(userId);
          if (version === undefined) this.held.delete(userId);
          else this.held.set(userId, version);
        }
      }),
    );
}
