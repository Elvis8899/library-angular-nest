import { Subject } from "rxjs";
import { changesOf, type Change, type Watched } from "./changes";

describe("changesOf", () => {
  const heard = (watched: readonly Watched[], ...sent: Change[]) => {
    const changes = new Subject<Change>();
    const told: Change[] = [];
    const live = { changes: () => changes };
    changesOf(live, watched).subscribe((change) => told.push(change));
    sent.forEach((change) => {
      changes.next(change);
    });
    return told.length;
  };

  it("Should tell every change of a resource watched alone", () => {
    expect(
      heard(["users"], { resource: "users", key: "a" }, { resource: "users" }),
    ).toBe(2);
  });

  it("Should tell only the changes of the values watched, or of none", () => {
    const pallets = { resource: "stock", section: () => "pallet" } as const;
    expect(
      heard(
        [pallets],
        { resource: "stock" },
        { resource: "stock", section: "pallet", key: "a" },
        { resource: "stock", section: "panel" },
      ),
    ).toBe(2);
    // Each of them, when several are
    expect(
      heard(
        [{ ...pallets, key: () => "b" }],
        { resource: "stock", section: "pallet", key: "a" },
        { resource: "stock", section: "pallet", key: "b" },
      ),
    ).toBe(1);
  });

  it("Should leave out a field given as undefined", () => {
    expect(
      heard([{ resource: "stock", key: undefined }], {
        resource: "stock",
        key: "a",
      }),
    ).toBe(1);
  });
});
