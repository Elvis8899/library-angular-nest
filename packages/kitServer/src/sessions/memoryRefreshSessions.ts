import { O, TE } from "../application/monads.js";
import {
  RefreshSessionStore,
  rotatedSession,
  type RefreshSession,
  type RotationOutcome,
  type SessionRotation,
} from "./refreshSessions.js";

/**
 * The refresh sessions in memory, doing what a database's adapter does
 * (`rotatedSession`'s rule): the specs' `RefreshSessionStore`, and the fake
 * an app's port binding names beside its database adapter
 * (`portBinding({ port: RefreshSessionStore, real, fake:
 * MemoryRefreshSessions })`), which is why it lives in `/sessions` and not
 * only in `/testing`. `find` and `held` read the sessions, which the port
 * doesn't.
 */
export class MemoryRefreshSessions extends RefreshSessionStore {
  private readonly sessions = new Map<string, RefreshSession>();

  /** The session, if it's there. */
  find = (id: string): O.Option<RefreshSession> =>
    O.fromNullable(this.sessions.get(id));

  /** Every session it holds, oldest first: what a spec checks a login or
   * a refresh left. */
  held = (): readonly RefreshSession[] => [...this.sessions.values()];

  create = (session: RefreshSession): TE.TaskEither<Error, void> => {
    if (this.sessions.has(session.id))
      return TE.left(new Error(`Refresh session ${session.id} exists`));
    this.sessions.set(session.id, { ...session });
    return TE.right(undefined);
  };

  rotate = (
    rotation: SessionRotation,
  ): TE.TaskEither<Error, RotationOutcome> => {
    const rotated = O.chain(rotatedSession(rotation))(this.find(rotation.id));
    if (O.isNone(rotated)) return TE.right("refused");
    this.sessions.set(rotation.id, rotated.value.session);
    return TE.right(rotated.value.outcome);
  };

  deleteById = (id: string): TE.TaskEither<Error, void> => {
    this.sessions.delete(id);
    return TE.right(undefined);
  };

  deleteExpired = (userId: string, now: Date): TE.TaskEither<Error, void> => {
    for (const [id, session] of this.sessions)
      if (session.userId === userId && session.expiresAt < now)
        this.sessions.delete(id);
    return TE.right(undefined);
  };
}
