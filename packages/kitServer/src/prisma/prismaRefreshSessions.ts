import { FPF, TE } from "../application/monads.js";
import {
  RefreshSessionStore,
  rotationUpdates,
  type RefreshSession,
  type RotationOutcome,
  type SessionRotation,
} from "../sessions/refreshSessions.js";
import { prismaTasks, type PrismaTasks } from "./prismaTasks.js";

// What the rotation's two writes match and set
type Rotation = ReturnType<typeof rotationUpdates>[number];

/** The refresh sessions' model, as Prisma's delegate writes it. */
export interface RefreshSessionRows {
  create(args: { data: RefreshSession }): Promise<unknown>;
  updateMany(args: Rotation): Promise<{ count: number }>;
  deleteMany(args: {
    where: { id: string } | { userId: string; expiresAt: { lt: Date } };
  }): Promise<unknown>;
}

/**
 * The refresh sessions in the app's table, through Prisma: a model with
 * `id`, `userId`, `currentJti`, `previousJti` and `rotatedAt` (nullable) and
 * `expiresAt`. The app's adapter names its model:
 *
 *   export class RealRefreshSessionRepository extends PrismaRefreshSessions {
 *     constructor(prisma: PrismaService) {
 *       super(() => prisma.refreshSession);
 *     }
 *   }
 *   injectable(RealRefreshSessionRepository, [PrismaService]);
 *
 * A rotation is at most two conditional updates, from the current jti, then
 * from the previous one within its grace, so two concurrent uses of one
 * current token can't both rotate from it.
 */
export abstract class PrismaRefreshSessions extends RefreshSessionStore {
  private readonly rows: PrismaTasks<RefreshSessionRows>;

  constructor(model: () => RefreshSessionRows) {
    super();
    this.rows = prismaTasks(model);
  }

  create = (session: RefreshSession): TE.TaskEither<Error, void> =>
    FPF.pipe(this.rows.create({ data: session }), TE.asUnit);

  rotate = (
    rotation: SessionRotation,
  ): TE.TaskEither<Error, RotationOutcome> => {
    const [fromCurrent, fromPrevious] = rotationUpdates(rotation);
    return FPF.pipe(
      this.rows.updateMany(fromCurrent),
      TE.chain(({ count }): TE.TaskEither<Error, RotationOutcome> =>
        count === 1
          ? TE.right("rotated")
          : FPF.pipe(
              this.rows.updateMany(fromPrevious),
              TE.map(({ count }) => (count === 1 ? "replayed" : "refused")),
            ),
      ),
    );
  };

  deleteById = (id: string): TE.TaskEither<Error, void> =>
    FPF.pipe(this.rows.deleteMany({ where: { id } }), TE.asUnit);

  deleteExpired = (userId: string, now: Date): TE.TaskEither<Error, void> =>
    FPF.pipe(
      this.rows.deleteMany({ where: { userId, expiresAt: { lt: now } } }),
      TE.asUnit,
    );
}
