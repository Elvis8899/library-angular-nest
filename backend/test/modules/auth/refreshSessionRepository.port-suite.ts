import { executeTask, executeTasks } from "@elvis8899/kit-server";
import {
  RefreshSession,
  RefreshSessionStore,
} from "@elvis8899/kit-server/sessions";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { createTestId, TableNameEnum } from "@test/util/defaultIds";
import { RepositoryKind, useRepositories } from "@test/util/repositorySuite";

/** What the kit's RefreshSessionStore promises, for its memory store and
 * the Prisma one. The port has no read: a session is there while rotate
 * takes it. */
export const refreshSessionRepositorySuite = (kind: RepositoryKind) =>
  describe(`[Suite] RefreshSessionStore (${kind})`, () => {
    const ctx = useRepositories(kind, (get) => ({
      sessions: get(RefreshSessionStore),
      users: get(UserRepository),
    }));
    const user = new UserBuilder().build();
    const now = new Date("2026-10-21T12:00:00Z");
    const tomorrow = new Date("2026-10-22T12:00:00Z");
    const yesterday = new Date("2026-10-20T12:00:00Z");
    const jti = (n: number) => createTestId(TableNameEnum.None, n);
    const session = (n: number, expiresAt = tomorrow): RefreshSession => ({
      id: createTestId(TableNameEnum.RefreshSession, n),
      userId: user.id,
      currentJti: jti(n),
      expiresAt,
    });
    // The token `used` replaced by `next`; a replaced one rotates again if
    // replaced since `reusableSince`
    const rotating = (
      id: string,
      used: number,
      next: number,
      { at = now, reusableSince = new Date("2026-10-21T11:59:00Z") } = {},
    ) =>
      executeTask(
        ctx.sessions.rotate({
          id,
          jti: jti(used),
          newJti: jti(next),
          expiresAt: tomorrow,
          now: at,
          reusableSince,
        }),
      );
    // From the stored current jti, without the grace
    const rotates = (stored: RefreshSession, newJti = 9) =>
      executeTask(
        ctx.sessions.rotate({
          id: stored.id,
          jti: stored.currentJti,
          newJti: jti(newJti),
          expiresAt: tomorrow,
          now,
          reusableSince: new Date("2026-10-21T12:00:01Z"),
        }),
      );

    beforeEach(async () => {
      await executeTask(ctx.users.save(user));
    });

    it("Should rotate the session only from its current jti", async () => {
      const stored = session(1);
      await executeTask(ctx.sessions.create(stored));

      expect(await rotates(stored, 2)).toBe("rotated");
      // Reused: the jti is no longer the current one
      expect(await rotates(stored, 3)).toBe("refused");
      expect(await rotates({ ...stored, currentJti: jti(2) })).toBe("rotated");
    });

    it("Should rotate again from the token just replaced, for a while", async () => {
      const { id } = session(1);
      await executeTask(ctx.sessions.create(session(1)));
      // 1 replaced by 2 at noon
      expect(await rotating(id, 1, 2)).toBe("rotated");

      // Its answer lost: 1 again, within the grace, replaces 2 by 3
      expect(
        await rotating(id, 1, 3, {
          reusableSince: new Date("2026-10-21T11:59:30Z"),
        }),
      ).toBe("replayed");
      expect(await rotating(id, 2, 4)).toBe("refused");
      // From the first rotation's time: past it, 1 no longer rotates
      expect(
        await rotating(id, 1, 5, {
          reusableSince: new Date("2026-10-21T12:00:01Z"),
        }),
      ).toBe("refused");
      // 3 rotates as the current one; then 1 isn't the previous any more
      expect(await rotating(id, 3, 6)).toBe("rotated");
      expect(await rotating(id, 1, 7)).toBe("refused");
      expect(await rotating(id, 3, 8)).toBe("replayed");
    });

    it("Should delete a session, even if it no longer exists", async () => {
      await executeTask(ctx.sessions.create(session(1)));

      await executeTask(ctx.sessions.deleteById(session(1).id));
      await executeTask(ctx.sessions.deleteById(session(1).id));

      expect(await rotates(session(1))).toBe("refused");
    });

    it("Should delete only the user's sessions expired before now, rotated ones too", async () => {
      await executeTasks(
        ctx.sessions.create(session(1, yesterday)),
        ctx.sessions.create(session(2)),
        ctx.sessions.create(session(3)),
        // Ends right now: not expired yet
        ctx.sessions.create(session(5, now)),
      );
      // Rotated to a date already gone
      await executeTask(
        ctx.sessions.rotate({
          id: session(3).id,
          jti: session(3).currentJti,
          newJti: jti(4),
          expiresAt: yesterday,
          now,
          reusableSince: now,
        }),
      );

      await executeTask(ctx.sessions.deleteExpired(user.id, now));

      expect(await rotates(session(1))).toBe("refused");
      expect(await rotates(session(2))).toBe("rotated");
      expect(await rotates(session(5))).toBe("rotated");
      expect(await rotates({ ...session(3), currentJti: jti(4) })).toBe(
        "refused",
      );
    });
  });
