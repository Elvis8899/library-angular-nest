import { route } from "@elvis8899/kit-routes";
import { describe, expect, it } from "vitest";
import { type AppModule, defineModule } from "../application/appModule.js";
import { Container, factory, injectable } from "../application/container.js";
import type { RouteCheck } from "../http/bindRoutes.js";
import { moduleBoundaries } from "./moduleBoundaries.js";
import { boundRoute } from "./routeChecks.js";

// The shared infrastructure
class Clock {}
class Logger {
  constructor(readonly clock: Clock) {}
}
injectable(Logger, [Clock]);

// The user module's
abstract class Users {}
class MemoryUsers extends Users {}
class UserReads {}
class Hasher {}
class Register {
  constructor(
    readonly users: Users,
    readonly hasher: Hasher,
    readonly logger: Logger,
  ) {}
}
injectable(Register, [Users, Hasher, Logger]);

// The rental module's
class Gate {}
class RentalCheck implements RouteCheck {
  constructor(readonly gate: Gate) {}
  check() {
    return undefined;
  }
}
injectable(RentalCheck, [Gate]);
class Rent {
  constructor(
    readonly users: Users,
    readonly reads: UserReads,
    readonly container: Container,
  ) {}
}
injectable(Rent, [Users, UserReads, Container]);
class Plain {}

const shared = defineModule({ name: "shared", providers: [Clock, Logger] });
const user = defineModule({
  name: "user",
  providers: [
    { provide: Users, useClass: MemoryUsers },
    UserReads,
    Hasher,
    Register,
  ],
  // A route without checks of its own
  routes: [boundRoute()],
});
const rental = (more: Partial<AppModule> = {}) =>
  defineModule({
    name: "rental",
    providers: [Gate, RentalCheck, Rent],
    uses: [Users],
    routes: [
      boundRoute(
        { checks: [RentalCheck, { check: () => undefined }] },
        route.get("rentals", {}),
      ),
    ],
    ...more,
  });

describe("moduleBoundaries", () => {
  it("Should pass modules that take only their own, the shared, the open and what they use", () => {
    expect(
      moduleBoundaries([shared, user, rental()], { open: [UserReads] }),
    ).toEqual([]);
  });

  it("Should name what a class or a route's check takes of another module without using it", () => {
    expect(
      moduleBoundaries([
        shared,
        user,
        rental({ uses: [] }),
        defineModule({
          name: "gated",
          providers: [Plain],
          routes: [boundRoute({ checks: [RentalCheck] })],
        }),
      ]),
    ).toEqual([
      "Rent (rental) takes Users, user's: list it among rental's uses (its defineModule's)",
      "Rent (rental) takes UserReads, user's: list it among rental's uses (its defineModule's)",
      "gated's routes (gated) takes RentalCheck, rental's: list it among gated's uses (its defineModule's)",
    ]);
  });

  it("Should name what each kind of provider takes", () => {
    abstract class Port {}
    abstract class Settings {}
    const anonymous = (() => class {})();
    const takers = defineModule({
      name: "takers",
      providers: [
        { provide: Port, useExisting: Hasher },
        factory(Plain, [Gate], (_gate: Gate) => new Plain()),
        { provide: Settings, useValue: {} },
        { provide: anonymous, useExisting: Gate },
      ],
    });

    expect(moduleBoundaries([shared, user, rental(), takers])).toEqual([
      "Rent (rental) takes UserReads, user's: list it among rental's uses (its defineModule's)",
      "Port (takers) takes Hasher, user's: list it among takers's uses (its defineModule's)",
      "Plain (takers) takes Gate, rental's: list it among takers's uses (its defineModule's)",
      "an anonymous class (takers) takes Gate, rental's: list it among takers's uses (its defineModule's)",
    ]);
  });

  it("Should keep the shared module to itself", () => {
    const leaky = defineModule({
      name: "core",
      providers: [Clock, Logger, Register],
      uses: [Users],
      routes: [boundRoute({ checks: [RentalCheck] })],
    });

    expect(
      moduleBoundaries([leaky, user, rental()], {
        shared: "core",
        open: [UserReads],
      }),
    ).toEqual([
      "core uses Users",
      "Register (core) takes Users, user's: move it to a module of its own",
      "Register (core) takes Hasher, user's: move it to a module of its own",
      "core's routes (core) takes RentalCheck, rental's: move it to a module of its own",
    ]);
  });

  it("Should refuse a use no other module provides, or none of its classes takes", () => {
    class Nobody {}

    expect(
      moduleBoundaries(
        [shared, user, rental({ uses: [Users, Hasher, Nobody, Gate] })],
        { open: [UserReads] },
      ),
    ).toEqual([
      "rental uses Hasher, which none of its classes takes",
      "rental uses Nobody, which no other module provides",
      "rental uses Gate, which no other module provides",
    ]);
  });

  it("Should refuse two modules of one name", () => {
    expect(
      moduleBoundaries([shared, user, user, rental()], { open: [UserReads] }),
    ).toEqual(["2 modules are named user"]);
  });

  it("Should check modules without a shared one", () => {
    expect(moduleBoundaries([user])).toEqual([
      "Register (user) takes Logger, nobody's: list it among user's uses (its defineModule's)",
    ]);
  });
});
