import { O, TE } from "../application/monads.js";

/**
 * A login's refresh session. Its refresh tokens are single-use: only the
 * one carrying `currentJti` is accepted, and each refresh replaces it. The
 * token a refresh replaced (`previousJti`, at `rotatedAt`) is accepted once
 * more for a short while (the sessions' grace): the answer carrying its
 * successor may have been lost on the way, and the browser sends it again.
 */
export interface RefreshSession {
  id: string;
  userId: string;
  currentJti: string;
  /** The jti the last rotation replaced; none before the first. */
  previousJti?: string | null;
  /** When `currentJti` replaced `previousJti`. */
  rotatedAt?: Date | null;
  expiresAt: Date;
}

/** A refresh: the session, the jti of the token used and the one replacing
 * it. */
export interface SessionRotation {
  id: string;
  /** The jti of the refresh token used. */
  jti: string;
  newJti: string;
  expiresAt: Date;
  /** When it rotates: the replaced token's grace starts then. */
  now: Date;
  /** A replaced token used since then still rotates the session. */
  reusableSince: Date;
}

/**
 * What a rotation did: `"rotated"` from the session's current token;
 * `"replayed"` from the one the last rotation replaced, within its grace
 * (its answer lost, or the same token sent twice); `"refused"`, nothing
 * written: that token was used before, or the session is gone.
 */
export type RotationOutcome = "rotated" | "replayed" | "refused";

/**
 * Where the refresh sessions are kept: the app's table
 * (`PrismaRefreshSessions`, in `/prisma`), or memory in specs
 * (`MemoryRefreshSessions`). There is no read: a session is there while
 * `rotate` takes it.
 */
export abstract class RefreshSessionStore {
  abstract create: (session: RefreshSession) => TE.TaskEither<Error, void>;
  /**
   * Atomically replaces the session's jti, only if it still is `jti`
   * (keeping `jti` as the previous one, rotated `now`), or if `jti` is the
   * previous one, replaced since `reusableSince` (keeping when it was).
   * It only stores: what a replay or a refusal means is `Sessions`'.
   */
  abstract rotate: (
    rotation: SessionRotation,
  ) => TE.TaskEither<Error, RotationOutcome>;
  /** Ends the session; nothing when it's gone already. */
  abstract deleteById: (id: string) => TE.TaskEither<Error, void>;
  /** Removes the user's sessions expired before `now`. */
  abstract deleteExpired: (
    userId: string,
    now: Date,
  ) => TE.TaskEither<Error, void>;
}

/**
 * The rotation's rule on one session, for a store holding sessions in
 * memory: the session once rotated and how, or none when the token can't
 * rotate it. From the current jti, the replaced one becomes the previous;
 * from the previous one, within its grace, only the current one changes, so
 * the grace still counts from the first rotation.
 */
export const rotatedSession =
  ({ id, jti, newJti, expiresAt, now, reusableSince }: SessionRotation) =>
  (
    session: RefreshSession,
  ): O.Option<{
    session: RefreshSession;
    outcome: Exclude<RotationOutcome, "refused">;
  }> => {
    if (session.id !== id) return O.none;
    if (session.currentJti === jti)
      return O.some({
        session: {
          ...session,
          currentJti: newJti,
          previousJti: jti,
          rotatedAt: now,
          expiresAt,
        },
        outcome: "rotated",
      });
    const { previousJti, rotatedAt } = session;
    return previousJti === jti && rotatedAt && rotatedAt >= reusableSince
      ? O.some({
          session: { ...session, currentJti: newJti, expiresAt },
          outcome: "replayed",
        })
      : O.none;
  };

/**
 * The rotation's rule as two conditional writes, for a store in a database:
 * the first from the current jti, then, when it wrote nothing, the second
 * from the previous one within its grace. Each is a filter and the fields
 * it sets, as Prisma's `updateMany` takes them; one row written by the first
 * is a rotation, by the second a replay, none a refusal. Two concurrent uses of one current token can't
 * both win the first.
 */
export const rotationUpdates = ({
  id,
  jti,
  newJti,
  expiresAt,
  now,
  reusableSince,
}: SessionRotation) =>
  [
    {
      where: { id, currentJti: jti },
      data: { currentJti: newJti, previousJti: jti, rotatedAt: now, expiresAt },
    },
    {
      where: { id, previousJti: jti, rotatedAt: { gte: reusableSince } },
      data: { currentJti: newJti, expiresAt },
    },
  ] as const;
