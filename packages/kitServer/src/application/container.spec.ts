import { beforeEach, describe, expect, it } from "vitest";
import {
  Container,
  dependenciesOf,
  factory,
  injectable,
  type OnClose,
  type OnInit,
} from "./container.js";
import { preparation } from "./preparation.js";

abstract class Port {
  abstract name(): string;
}

class Adapter extends Port {
  name = () => "adapter";
}

class Other extends Port {
  name = () => "other";
}

class Service {
  constructor(readonly port: Port) {}
}
injectable(Service, [Port]);

// A subclass without a constructor takes its base's dependencies
class SubService extends Service {}

class Top {
  constructor(
    readonly service: Service,
    readonly port: Port,
  ) {}
}
injectable(Top, [Service, Port]);

class Undeclared {
  constructor(readonly port: Port) {}
}

class Plain {
  readonly made = Symbol("plain");
}

describe("[Unit] Container", () => {
  it("Should build a class with what it declares, once", () => {
    const container = new Container([
      Top,
      Service,
      { provide: Port, useClass: Adapter },
    ]);

    const top = container.get(Top);

    expect(top.port).toBeInstanceOf(Adapter);
    expect(top.service.port).toBe(top.port);
    expect(container.get(Top)).toBe(top);
  });

  it("Should give a value, another token's instance, or a factory's", () => {
    const adapter = new Adapter();
    const container = new Container([
      { provide: Port, useValue: adapter },
      { provide: Adapter, useExisting: Port },
      factory(Service, [Port], (port) => new Service(port)),
    ]);

    expect(container.get(Adapter)).toBe(adapter);
    expect(container.get(Service).port).toBe(adapter);
  });

  it("Should build a subclass with its base's dependencies", () => {
    const container = new Container([SubService, Adapter]).provide({
      provide: Port,
      useExisting: Adapter,
    });

    expect(container.get(SubService).port).toBe(container.get(Adapter));
    expect(dependenciesOf(SubService)).toEqual([Port]);
    expect(dependenciesOf(Plain)).toBeUndefined();
  });

  it("Should build a class taking nothing without a declaration", () => {
    expect(new Container([Plain]).get(Plain)).toBeInstanceOf(Plain);
  });

  it("Should keep one provider for a token provided twice the same way", () => {
    const same = { provide: Port, useClass: Adapter };
    const plain = new Plain();
    const container = new Container([
      Service,
      Service,
      same,
      { provide: Port, useClass: Adapter },
      same,
      { provide: Plain, useValue: plain },
      { provide: Plain, useValue: plain },
      { provide: Adapter, useExisting: Port },
      { provide: Adapter, useExisting: Port },
    ]);

    expect(container.tokens()).toEqual([Service, Port, Plain, Adapter]);
  });

  it.each([
    [
      "a class and an object",
      [Adapter, { provide: Adapter, useValue: new Adapter() }],
    ],
    [
      "two classes",
      [
        { provide: Port, useClass: Adapter },
        { provide: Port, useClass: Other },
      ],
    ],
    [
      "two factories",
      [
        factory(Port, [], () => new Adapter()),
        factory(Port, [], () => new Adapter()),
      ],
    ],
  ])("Should refuse a token provided twice differently: %s", (_case, list) => {
    expect(() => new Container(list)).toThrow(/is provided twice, differently/);
  });

  it("Should name the chain to a token nothing provides", () => {
    const container = new Container([Top, Service]);

    expect(() => container.get(Top)).toThrow(
      "Nothing provides Port: Top → Service → Port",
    );
  });

  it("Should name a cycle", () => {
    class A {
      constructor(readonly b: unknown) {}
    }
    class B {
      constructor(readonly a: A) {}
    }
    injectable(A, [B]);
    injectable(B, [A]);

    expect(() => new Container([A, B]).get(A)).toThrow(
      "Dependency cycle: A → B → A",
    );
  });

  it("Should name an anonymous class", () => {
    const anonymous = [class {}][0];
    if (!anonymous) throw new Error("no class");
    const container = new Container([
      factory(anonymous, [Port], (port) => ({ port })),
    ]);

    expect(() => container.get(anonymous)).toThrow(
      "Nothing provides Port: an anonymous class → Port",
    );
  });

  it("Should refuse a class taking dependencies it doesn't declare", () => {
    const container = new Container([Undeclared, Adapter]);

    expect(() => container.get(Undeclared)).toThrow(
      "Undeclared takes 1 dependencies but declares none",
    );
  });

  it("Should override a token, or provide another, before it's built", () => {
    const adapter = new Other();
    const container = new Container([
      Service,
      { provide: Port, useClass: Adapter },
    ]).override(Port, adapter);

    expect(container.has(Port)).toBe(true);
    expect(container.has(Other)).toBe(false);
    expect(container.get(Service).port).toBe(adapter);
    expect(() => container.override(Port, new Adapter())).toThrow(
      "Port is already built",
    );
  });

  it("Should prepare every instance of a base with what it takes", () => {
    abstract class Prepared {
      port?: Port;
    }
    class Thing extends Prepared {}
    const ported = preparation(Prepared, [Port], (instance, port) => {
      instance.port = port;
    });
    const container = new Container([Thing, Plain, Adapter], {
      prepare: [ported],
    }).provide({
      provide: Port,
      useExisting: Adapter,
    });

    expect(container.get(Thing).port).toBe(container.get(Adapter));
    expect(container.get(Plain)).not.toHaveProperty("port");
  });

  describe("Lifecycle", () => {
    const events: string[] = [];

    class Connection implements OnInit, OnClose {
      onInit() {
        events.push("connect");
      }
      async onClose() {
        await Promise.resolve();
        events.push("disconnect");
      }
    }

    class Store implements OnInit, OnClose {
      constructor(readonly connection: Connection) {}
      async onInit() {
        await Promise.resolve();
        events.push("open store");
      }
      onClose() {
        events.push("close store");
      }
    }
    injectable(Store, [Connection]);

    beforeEach(() => {
      events.length = 0;
    });

    it("Should build everything on init, then init it in dependency order, and close it in the reverse", async () => {
      const container = new Container([
        Store,
        Plain,
        { provide: Connection, useClass: Connection },
        { provide: Port, useClass: Adapter },
        { provide: Adapter, useExisting: Port },
      ]);

      await container.init();
      expect(events).toEqual(["connect", "open store"]);
      await container.close();

      expect(events).toEqual([
        "connect",
        "open store",
        "close store",
        "disconnect",
      ]);
    });

    it("Should close only what was built", async () => {
      const container = new Container([Store, Connection]);
      container.get(Connection);

      await container.close();

      expect(events).toEqual(["disconnect"]);
    });
  });
});

describe("[Unit] Container itself", () => {
  it("Should give itself for Container", () => {
    class Finder {
      constructor(readonly container: Container) {}
    }
    injectable(Finder, [Container]);
    const container = new Container([Finder]);

    expect(container.get(Finder).container).toBe(container);
  });
});
