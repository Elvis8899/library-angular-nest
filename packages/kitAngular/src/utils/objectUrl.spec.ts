import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { createInjectionContextFactory } from "@elvis8899/kit-angular-testing";
import { objectUrlOf } from "./objectUrl";

describe("objectUrlOf", () => {
  const createInjectionContext = createInjectionContextFactory({
    providers: [],
  });

  afterEach(() => vi.restoreAllMocks());

  it("Should give the blob's URL, freeing it when the blob changes", () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:one");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockReturnValue();
    const spectator = createInjectionContext();
    const blob = signal<Blob | null>(new Blob(["png"]));
    const url = spectator.runInInjectionContext(() => objectUrlOf(blob));
    expect(url()).toBe("blob:one");
    TestBed.tick();

    blob.set(null);
    expect(url()).toBeNull();
    TestBed.tick();
    expect(revoke).toHaveBeenCalledWith("blob:one");
  });
});
