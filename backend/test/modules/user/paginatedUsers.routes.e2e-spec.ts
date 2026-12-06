import { Prisma } from "@db/generated/client";
import { executeTask } from "@elvis8899/kit-server";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { UserRoleEnum } from "@modules/user/domain/user.entity";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";
const mockAuthGuard = new MockAuthCheckBuilder();

let userRepository: UserRepository;
const e2e = useE2eApp({ authCheck: mockAuthGuard, resetEachTest: true });

beforeAll(() => {
  userRepository = e2e.get(UserRepository);
});

describe("[e2e] GET /v1/users", () => {
  const v1Route = "/v1/users";

  it("Should respond 200 with user List", async () => {
    const user = new UserBuilder().withName("Test").build();
    await executeTask(userRepository.save(user));

    const response = await e2e.http().get(v1Route).query({
      limit: 10,
      page: 0,
    });
    expect(response.status).toBe(HttpStatus.OK);
    expect(response.body?.count).toBe(1);
    expect(response.body?.data?.length).toBe(1);
    expect(response.body?.data?.[0]).not.toHaveProperty("password");
  });

  it("Should respond 403 for client role", async () => {
    mockAuthGuard.withRole(UserRoleEnum.Client);
    const response = await e2e.http().get(v1Route).query({
      limit: 10,
      page: 0,
    });
    mockAuthGuard.reset();
    expect(response.status).toBe(HttpStatus.FORBIDDEN);
  });

  it("Should respond 500 without the database's error details", async () => {
    // The kind of error Prisma throws for a unique constraint, with the
    // constraint and table names in its fields
    const databaseError = new Prisma.PrismaClientKnownRequestError(
      'duplicate key value violates unique constraint "User_email_key"',
      { code: "P2002", clientVersion: "7.10.1", meta: { modelName: "User" } },
    );
    const findMany = vi
      .spyOn(e2e.prisma.user, "findMany")
      .mockRejectedValueOnce(databaseError);

    const response = await e2e.http().get("/v1/users");

    findMany.mockRestore();
    expect(response.status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(response.body).toEqual({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: "Internal Server Error",
      message: "Algo deu errado. Tente novamente.",
      messages: {
        "pt-BR": "Algo deu errado. Tente novamente.",
        "en-US": "Something went wrong. Please try again.",
      },
      code: "unknown",
    });
  });

  it("Should respond 200 with empty list", async () => {
    const response = await e2e.http().get(v1Route).query({
      limit: 100,
      page: 1,
    });
    expect(response.status).toBe(HttpStatus.OK);
    expect(response.body?.count).toBe(0);
  });
});
