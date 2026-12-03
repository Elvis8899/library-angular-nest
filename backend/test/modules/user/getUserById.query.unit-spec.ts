import { executeTask } from "@elvis8899/kit-server";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { UserNotFoundException } from "@modules/user/domain/user.errors";
import { GetUserByIdQuery } from "@modules/user/queries/getUserById.query";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { useHandlerModule } from "@test/util/handlerModule";

//Adapters

describe("[Unit] List Users", () => {
  const ctx = useHandlerModule({ providers: [GetUserByIdQuery] }, (get) => ({
    userRepository: get(UserRepository),
    getUserByIdQuery: get(GetUserByIdQuery),
  }));

  it("Should get user if he exists", async () => {
    //Given a valid query
    const user = new UserBuilder().build();

    const query = { id: user.id };

    //With users in database
    await executeTask(ctx.userRepository.save(user));

    //When we get user id
    const result = await ctx.getUserByIdQuery.execute(query);
    //Then it should show his data
    expect(result.id).toBe(user.id);
  });

  it("Shouldnt get user if id is invalid", async () => {
    //Given a valid query
    const query = { id: "00000000-0000-0000-0001-000000000000" };

    //With users in database
    const user = new UserBuilder(1).build();
    await executeTask(ctx.userRepository.save(user));

    //When get user
    const resultPromise = ctx.getUserByIdQuery.execute(query);
    //Then it should show a list of users

    await expect(resultPromise).rejects.toBeInstanceOf(UserNotFoundException);
  });

  it("Shouldnt get user if there isnt users", async () => {
    //Given a valid query and no users in database

    const user = new UserBuilder(1).build();
    const query = { id: user.id };

    //When we list users
    const resultPromise = ctx.getUserByIdQuery.execute(query);
    //Then it should throw an UserNotFoundException
    await expect(resultPromise).rejects.toBeInstanceOf(UserNotFoundException);
  });
});
