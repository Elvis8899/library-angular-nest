import { FPF, T, TE } from "../application/monads.js";

/**
 * Where the logins' access versions are read: the app's adapter over its
 * accounts (a column of its users). The app writes them itself, in the
 * same write as the change they follow. It reads across tenants: a
 * socket's handshake has no request context, so an app whose database
 * client scopes reads by tenant (a request's school) reads these outside
 * that scope (its ids are unique across tenants).
 */
export abstract class AccessVersionStore {
  /** The current access versions of these logins; one that doesn't exist
   * is left out. */
  abstract versionsOf: (
    userIds: readonly string[],
  ) => TE.TaskEither<Error, ReadonlyMap<string, number>>;
}

/**
 * Some logins' versions moved: their sessions `ended` (logout,
 * deactivation, a new password, a deletion: their refresh fails too), or
 * only their access changed (`accessChanged`: a role, a permission, what
 * their tokens say), their refresh carrying the new access.
 */
export interface AccessChange {
  userIds: readonly string[];
  reason: "ended" | "accessChanged";
  /** The session an `ended` spared (`EndedOptions.except`): the writer's
   * own, whose tab gets its new tokens in the write's answer. */
  except?: SparedSession;
  /** The one session that ended (`Sessions.end`), the login's others going
   * on: a listener closes its sockets alone. */
  only?: SparedSession;
}

/** A login's session, by the id its tokens carry (`sid`). */
export interface SparedSession {
  sid: string;
}

/** How an `ended` goes. */
export interface EndedOptions {
  /**
   * The session the write spares, by its `sid` (the request's claims'):
   * the one that made it, when its answer carries the login's new tokens
   * (a new password changed by its owner). Its open sockets stay open, and
   * the announcement says so, so the tab isn't told to refresh with the
   * refresh token the same write ended before the answer reaches it. No
   * `sid` (a token from before access tokens carried one) spares nothing.
   */
  except?: { sid?: string | undefined };
}

/** What announces a change to the logins' open tabs: the app's event,
 * published after the new versions are held. */
export type AccessAnnouncement = (
  userIds: readonly string[],
  change: AccessChange,
) => TE.TaskEither<Error, void>;

/** What a read of the store found for a login, and which read it was. */
interface HeldVersion {
  read: number;
  /** undefined: the login didn't exist. */
  version: number | undefined;
}

/** What hears each change (`AccessVersions.watch`): an open socket's
 * server, which closes or re-checks those logins' sockets. */
export type AccessChangeListener = (change: AccessChange) => void;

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
  // Each login's latest read, one that found no login too: forgotten, a
  // slower read from before its deletion would bring it back
  private readonly held = new Map<string, HeldVersion>();
  // The sessions ended by themselves, their login's versions as they were,
  // until no access token of theirs can be valid
  private readonly endedSessions = new Map<string, Date>();
  // How many reads started, which numbers them
  private reads = 0;
  private readonly listeners = new Set<AccessChangeListener>();

  constructor(
    private readonly store: AccessVersionStore,
    private readonly announce: AccessAnnouncement = () => TE.right(undefined),
  ) {}

  /** Whether a token carrying `version` is the login's current one; never
   * for a login that doesn't exist, nor for a session (`sid`) that ended by
   * itself. */
  isCurrent = (
    userId: string,
    version: number,
    sid?: string,
  ): TE.TaskEither<Error, boolean> =>
    sid !== undefined && this.endedSessions.has(sid)
      ? TE.right(false)
      : this.holds(userId, version)
        ? TE.right(true)
        : FPF.pipe(
            this.hold([userId]),
            TE.map(() => this.holds(userId, version)),
          );

  /**
   * After a write that moved these logins' access versions, their access
   * changed (a role, a permission) but their sessions go on: holds the new
   * ones, so older tokens are refused from the next request, announces it
   * (the sessions' `announce`: the app's event telling their open tabs),
   * then tells the listeners (`watch`), their sockets closed or re-checked.
   * None changed, nothing to do.
   */
  changed = (userIds: readonly string[]): TE.TaskEither<Error, void> =>
    this.moved({ userIds, reason: "accessChanged" });

  /**
   * As `changed`, after a write that ended these logins' sessions (logout,
   * deactivation, a new password, a deletion): the listeners close their
   * sockets, but those of the session it spares (`except`: the writer's
   * own, when the write answers it new tokens).
   */
  ended = (
    userIds: readonly string[],
    options: EndedOptions = {},
  ): TE.TaskEither<Error, void> => {
    const sid = options.except?.sid;
    return this.moved({
      userIds,
      reason: "ended",
      ...(sid === undefined ? {} : { except: { sid } }),
    });
  };

  /**
   * One session of a login ended, its others going on (`Sessions.end`,
   * which an app calls instead): its access tokens are refused from the
   * next request, kept in mind `until` the last of them expires, and the
   * listeners close its sockets. Nothing is announced: the login's other
   * tabs have nothing to do.
   */
  endedSession = (
    { userId, sid }: { userId: string; sid: string },
    { now, until }: { now: Date; until: Date },
  ): void => {
    for (const [ended, expiry] of this.endedSessions)
      if (expiry < now) this.endedSessions.delete(ended);
    this.endedSessions.set(sid, until);
    this.tell({ userIds: [userId], reason: "ended", only: { sid } });
  };

  /**
   * Hears each change `changed`, `ended` and `Sessions.end` tell, after it is held and
   * announced, until the returned function is called. A listener that
   * throws doesn't stop the others, nor the write that told it.
   */
  watch = (listener: AccessChangeListener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** As `changed`, without the announcement nor the listeners: the new
   * versions held, every open socket left as it is, the tabs finding out
   * at their next request. A write that ends the sessions but its own
   * (a new password answering new tokens) calls `ended` with `except`
   * instead, which closes the other sessions' sockets. */
  hold =
    (userIds: readonly string[]): TE.TaskEither<Error, void> =>
    () => {
      // Numbered as it starts. A read started before another may answer
      // after it with what a write has replaced since: for each login, what
      // the later one found stays. By their order and not the higher
      // version: a deleted login has none to compare, and a database
      // restored to lower versions is followed
      const read = (this.reads += 1);
      return FPF.pipe(
        this.store.versionsOf(userIds),
        TE.map((versions) => {
          for (const userId of userIds) {
            if ((this.held.get(userId)?.read ?? 0) < read)
              this.held.set(userId, { read, version: versions.get(userId) });
          }
        }),
      )();
    };

  private holds = (userId: string, version: number): boolean =>
    this.held.get(userId)?.version === version;

  // Held, then announced, then heard: an app's announcement reaches the
  // tabs before their sockets close, and the sockets close even when it
  // fails
  private moved = (change: AccessChange): TE.TaskEither<Error, void> =>
    change.userIds.length === 0
      ? TE.right(undefined)
      : FPF.pipe(
          this.hold(change.userIds),
          TE.chain(() =>
            FPF.pipe(
              this.announce(change.userIds, change),
              T.chainFirstIOK(() => () => {
                this.tell(change);
              }),
            ),
          ),
        );

  private tell = (change: AccessChange): void => {
    for (const listener of this.listeners) {
      try {
        listener(change);
      } catch {
        // Its own failure: the change is held all the same
      }
    }
  };
}
