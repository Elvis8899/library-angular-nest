import { FPF, injectable, TE } from "@elvis8899/kit-server";
import {
  RefreshSession,
  RefreshSessionStore,
  rotationUpdates,
  SessionRotation,
} from "@elvis8899/kit-server/sessions";
import { PrismaService } from "@shared/prisma/prisma.service";
import { prismaTasks } from "@shared/utils/database/prismaTasks";

/** The kit's refresh sessions in their table. */
export class RealRefreshSessionRepository implements RefreshSessionStore {
  constructor(private prisma: PrismaService) {}

  private sessions = prismaTasks(() => this.prisma.refreshSession);

  create = (session: RefreshSession): TE.TaskEither<Error, void> =>
    FPF.pipe(this.sessions.create({ data: session }), TE.asUnit);

  // Conditional updates, so two concurrent uses of one token cannot both
  // win from the current jti: from it, then from the previous one within
  // its grace
  rotate = (rotation: SessionRotation): TE.TaskEither<Error, boolean> => {
    const [fromCurrent, fromPrevious] = rotationUpdates(rotation);
    return FPF.pipe(
      this.sessions.updateMany(fromCurrent),
      TE.chain(({ count }) =>
        count === 1
          ? TE.right({ count })
          : this.sessions.updateMany(fromPrevious),
      ),
      TE.map(({ count }) => count === 1),
    );
  };

  deleteById = (id: string): TE.TaskEither<Error, void> =>
    FPF.pipe(this.sessions.deleteMany({ where: { id } }), TE.asUnit);

  deleteExpired = (userId: string, now: Date): TE.TaskEither<Error, void> =>
    FPF.pipe(
      this.sessions.deleteMany({ where: { userId, expiresAt: { lt: now } } }),
      TE.asUnit,
    );
}
injectable(RealRefreshSessionRepository, [PrismaService]);
