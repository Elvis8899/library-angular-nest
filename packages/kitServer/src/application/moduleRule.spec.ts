import { route } from "@elvis8899/kit-routes";
import { describe, expect, it } from "vitest";
import { boundRoute } from "../testing/routeChecks.js";
import { defineModule, joinModules } from "./appModule.js";
import { Container, injectable } from "./container.js";
import { moduleRule } from "./moduleRule.js";

// The shared infrastructure, a user module and a rental module that takes
// the user module's port
class Clock {}
abstract class Users {}
class MemoryUsers extends Users {
  constructor(readonly clock: Clock) {
    super();
  }
}
injectable(MemoryUsers, [Clock]);
class Hasher {}
class Rent {
  constructor(readonly users: Users) {}
}
injectable(Rent, [Users]);
class Audit {
  constructor(readonly users: Users) {}
}
injectable(Audit, [Users]);

const shared = defineModule({ name: "shared", providers: [Clock] });
const user = defineModule({
  name: "user",
  providers: [{ provide: Users, useClass: MemoryUsers }, Hasher],
});
const rental = (uses = [Users]) =>
  defineModule({ name: "rental", providers: [Rent], uses });

// A container held to the modules' rule, as serveApi's strictModules makes
// it
const strictContainer = (modules = [shared, user, rental()]) =>
  new Container(joinModules(modules).providers, {
    boundaries: moduleRule(modules, {}).boundaries,
  });

describe("A container held to the modules' rule", () => {
  it("Should build the providers that take only what their module may", async () => {
    const container = strictContainer();

    await container.init();

    expect(container.get(Rent).users).toBeInstanceOf(MemoryUsers);
  });

  it("Should refuse a provider taking another module's token its module doesn't use, naming both", () => {
    const container = strictContainer([shared, user, rental([])]);

    expect(() => container.get(Rent)).toThrow(
      "Rent (rental) takes Users, user's: list it among rental's uses (its defineModule's)",
    );
  });

  it("Should refuse a token two modules list when one of them mayn't take what it takes", () => {
    const audit = defineModule({ name: "audit", providers: [Audit] });
    const reporting = defineModule({
      name: "reporting",
      providers: [Audit],
      uses: [Users],
    });

    expect(() =>
      strictContainer([shared, user, reporting, audit]).get(Audit),
    ).toThrow(
      "Audit (audit) takes Users, user's: list it among audit's uses (its defineModule's)",
    );
  });

  it("Should keep the shared module's providers to the shared module", () => {
    const leaky = defineModule({ name: "shared", providers: [Clock, Rent] });

    expect(() => strictContainer([leaky, user]).get(Rent)).toThrow(
      "Rent (shared) takes Users, user's: move it to a module of its own",
    );
  });

  it("Should take a spec's stand-in, and a provider no module lists, as they are", () => {
    const modules = [shared, user, rental([])];
    const container = new Container(
      [...joinModules(modules).providers, Audit],
      { boundaries: moduleRule(modules, {}).boundaries },
    );
    const standIn = new Rent(new MemoryUsers(new Clock()));

    container.override(Rent, standIn);

    expect(container.get(Rent)).toBe(standIn);
    expect(container.get(Audit).users).toBeInstanceOf(MemoryUsers);
  });
});

describe("moduleRule's route checks", () => {
  class GateCheck {
    check() {
      return undefined;
    }
  }
  const gated = (uses = [GateCheck]) =>
    defineModule({
      name: "gated",
      providers: [],
      uses,
      routes: [boundRoute({ checks: [GateCheck] }, route.get("gated", {}))],
    });
  const gate = defineModule({ name: "gate", providers: [GateCheck] });

  it("Should name the first route check a module takes without using it", () => {
    expect(moduleRule([gate, gated([])], {}).routeRefusal()).toBe(
      "gated's routes (gated) takes GateCheck, gate's: list it among gated's uses (its defineModule's)",
    );
    expect(moduleRule([gate, gated()], {}).routeRefusal()).toBeUndefined();
  });
});
