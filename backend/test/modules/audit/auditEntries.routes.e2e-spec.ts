import { executeTask } from "@elvis8899/kit-server";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { UserRoleEnum } from "@modules/user/domain/user.entity";
import { BcryptPasswordHasher } from "@modules/user/utils/bcryptPasswordHasher";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

const authCheck = new MockAuthCheckBuilder();
const e2e = useE2eApp({ authCheck, resetEachTest: true });

// The mock guard's user
const admin = new UserBuilder(1)
  .withName("Admin")
  .withEmail("admin@example.com")
  .withCPF("")
  .withRole(UserRoleEnum.Admin)
  .build();

beforeEach(async () => {
  await executeTask(e2e.get(UserRepository).save(admin));
});

describe("[e2e] GET /v1/audit", () => {
  it("Should show who made each write, and not the reads", async () => {
    const bia = new UserBuilder(2).withName("Bia");
    await executeTask(e2e.get(UserRepository).save(bia.build()));
    await e2e.api.put("users/:id", {
      params: { id: bia.build().id },
      body: bia.withName("Beatriz").buildCreateDTO(),
    });
    await e2e.api.get("users");

    const page = await e2e.api.get("audit", { query: { useCase: "user" } });

    expect(page).toMatchObject({
      count: 1,
      data: [
        {
          userId: admin.id,
          userName: "Admin",
          useCase: "UpdateUser",
          recordId: bia.build().id,
          input: { id: bia.build().id, name: "Beatriz" },
        },
      ],
    });
    // The password is left out of the input
    expect(JSON.stringify(page)).not.toContain("password");
    expect(await e2e.prisma.auditEntry.count()).toBe(1);
  });

  it("Should name the account of a login and a refresh, and the session a refresh kept", async () => {
    const password = "123456";
    const user = new UserBuilder(3)
      .withPassword(await new BcryptPasswordHasher().hash(password))
      .build();
    await executeTask(e2e.get(UserRepository).save(user));
    const { refreshToken } = await e2e.api.post("login", {
      body: { email: user.email, password },
    });
    const refresh = () => e2e.api.post("refresh", { body: { refreshToken } });
    await refresh();
    // The same token again, as a tab that missed the answer does
    await refresh();

    const entries = await e2e.prisma.auditEntry.findMany({
      orderBy: { recordedAt: "asc" },
    });

    const session = await e2e.prisma.refreshSession.findFirstOrThrow();
    expect(entries).toMatchObject([
      { useCase: "LoginCommand", userId: user.id },
      {
        useCase: "RefreshTokenCommand",
        userId: user.id,
        recordId: session.id,
        input: { id: session.id },
      },
      {
        useCase: "RefreshTokenCommand",
        recordId: session.id,
        input: { id: session.id, replay: true },
      },
    ]);
  });

  it("Should not audit a refused write, logged in or not", async () => {
    // A body its contract refuses, past the typed calls
    await e2e.http().post("/v1/users").send({ name: "" });
    await e2e.refusal.post("refresh", { body: { refreshToken: "x" } });

    expect(await e2e.prisma.auditEntry.count()).toBe(0);
  });

  it("Should respond 422 for a period ending before it starts", async () => {
    expect(
      await e2e.refusal.get("audit", {
        query: {
          from: new Date("2026-10-22T00:00:00Z"),
          before: new Date("2026-10-21T00:00:00Z"),
        },
      }),
    ).toEqual({ status: HttpStatus.UNPROCESSABLE_ENTITY });
  });

  it("Should respond 403 to a client", async () => {
    authCheck.withRole(UserRoleEnum.Client);

    expect(await e2e.refusal.get("audit")).toEqual({
      status: HttpStatus.FORBIDDEN,
    });
  });
});
