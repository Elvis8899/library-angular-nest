import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { Container, injectable } from "../application/container.js";
import { portBindings } from "../database/portBindings.js";
import { fakeProviders, findPortBindings, realProviders } from "./index.js";
import { workerDatabaseUrl } from "./workerDatabase.js";

class Database {
  readonly url = "postgres://test";
}
abstract class ItemReads {
  abstract source(): string;
}
abstract class ItemsExported {
  abstract count(): number;
}
abstract class ItemRepository extends ItemReads {
  abstract count(): number;
}
class RealItems extends ItemRepository {
  constructor(readonly db: Database) {
    super();
  }
  source = () => this.db.url;
  count = () => 1;
}
injectable(RealItems, [Database]);
class FakeItems extends ItemRepository {
  source = () => "fake";
  count = () => 0;
}
abstract class NoteRepository {
  abstract source(): string;
}
class RealNotes extends NoteRepository {
  source = () => "real notes";
}
class FakeNotes extends NoteRepository {
  source = () => "fake notes";
}

const { portBinding } = portBindings(Database);
const itemPorts = portBinding({
  port: ItemRepository,
  real: RealItems,
  fake: FakeItems,
  reads: ItemReads,
  exported: ItemsExported,
});
const notePorts = portBinding({
  port: NoteRepository,
  real: RealNotes,
  fake: FakeNotes,
});

describe("findPortBindings", () => {
  const dir = mkdtempSync(join(tmpdir(), "kit-ports-"));
  for (const path of [
    "item/database/item.ports.ts",
    "note/database/note.ports.ts",
    "note/database/note.repository.port.ts",
  ]) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), "");
  }
  afterAll(() => {
    rmSync(dir, { recursive: true });
  });

  it("Should find each binding the matching files export, once", async () => {
    const files: Record<string, object> = {
      "item/database/item.ports": { itemPorts, again: itemPorts, other: 1 },
      "note/database/note.ports": { notePorts, none: null, port: {} },
    };

    expect(
      await findPortBindings({
        dir,
        pattern: /^\w+\/database\/\w+\.ports\.ts$/,
        load: (path) => Promise.resolve(files[path] ?? {}),
      }),
    ).toEqual([itemPorts, notePorts]);
  });
});

describe("The harnesses' providers", () => {
  it("Should bind each port, its Reads and what it exports to its fake", () => {
    const container = new Container(fakeProviders([itemPorts, notePorts]));

    expect(container.get(ItemRepository)).toBe(container.get(FakeItems));
    expect(container.get(ItemReads)).toBe(container.get(FakeItems));
    expect(container.get(ItemsExported)).toBe(container.get(FakeItems));
    expect(container.get(NoteRepository).source()).toBe("fake notes");
  });

  it("Should bind each port, its Reads and what it exports to its real repository", () => {
    const container = new Container([
      Database,
      ...realProviders([itemPorts, notePorts]),
    ]);

    expect(container.get(ItemRepository).source()).toBe("postgres://test");
    expect(container.get(ItemReads)).toBe(container.get(RealItems));
    expect(container.get(ItemsExported)).toBe(container.get(RealItems));
    expect(container.get(NoteRepository).source()).toBe("real notes");
  });
});

describe("workerDatabaseUrl", () => {
  it("Should name the worker's copy of the test database", () => {
    expect(
      workerDatabaseUrl("postgres://u:p@localhost:5432/app-test?x=1", "t1", 2),
    ).toBe("postgres://u:p@localhost:5432/app-test-t1-2?x=1");
  });
});
