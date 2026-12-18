import { signal } from "@angular/core";
import {
  createDirectiveFactory,
  SpectatorDirective,
} from "@elvis8899/kit-angular-testing";
import { ScrollAreaDirective } from "./scrollArea.directive";

describe("ScrollAreaDirective", () => {
  let spectator: SpectatorDirective<ScrollAreaDirective>;
  const observe = vi.fn();
  const disconnect = vi.fn();
  // A row's button, which an account's access or the data may take away
  const button = signal<"none" | "shown" | "disabled">("none");
  let resized: () => void;
  const createDirective = createDirectiveFactory(ScrollAreaDirective);

  // happy-dom lays nothing out: the sizes are set, and their change told
  const resize = (sizes: { scrollWidth?: number; scrollHeight?: number }) => {
    const all = {
      clientWidth: 350,
      clientHeight: 320,
      scrollWidth: 350,
      scrollHeight: 320,
      ...sizes,
    };
    Object.entries(all).forEach(([name, value]) =>
      Object.defineProperty(spectator.element, name, {
        configurable: true,
        value,
      }),
    );
    resized();
    spectator.detectChanges();
  };
  const create = (cell: string) => {
    spectator = createDirective(
      `<div appScrollArea="Available items" class="table-scroll">
        <table><tbody><tr><td>${cell}</td></tr></tbody></table>
      </div>`,
    );
  };
  const expectStop = () => {
    expect(spectator.element).toHaveAttribute("tabindex", "0");
    expect(spectator.element).toHaveAttribute("role", "group");
    expect(spectator.element).toHaveAttribute("aria-label", "Available items");
  };
  const expectNoStop = () => {
    expect(spectator.element).not.toHaveAttribute("tabindex");
    expect(spectator.element).not.toHaveAttribute("role");
    expect(spectator.element).not.toHaveAttribute("aria-label");
  };

  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = observe;
        disconnect = disconnect;
        constructor(callback: () => void) {
          resized = callback;
        }
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Should follow the size of the box and of its table, until destroyed", () => {
    create("Pine");
    expect(observe.mock.calls.flat()).toEqual([
      spectator.element,
      spectator.get("table"),
    ]);
    spectator.fixture.destroy();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it("Should be a named Tab stop only while the table doesn't fit", () => {
    create("Pine");
    expectNoStop();
    resize({ scrollWidth: 500 });
    expectStop();
    // Fits, but for the rounding
    resize({ scrollWidth: 351, scrollHeight: 321 });
    expectNoStop();
    resize({ scrollHeight: 600 });
    expectStop();
  });

  it("Should leave the stop to what the table holds", () => {
    create(`<button type="button">Edit</button>`);
    resize({ scrollWidth: 500 });
    expectNoStop();
  });

  it("Should be a stop when what it holds can't take the focus", () => {
    create(`<button disabled type="button">Edit</button>`);
    resize({ scrollWidth: 500 });
    expectStop();
  });

  it("Should follow the buttons its rows get and lose, without a new size", async () => {
    button.set("none");
    spectator = createDirective(
      `<div appScrollArea="Available items" class="table-scroll">
        <table><tbody><tr><td>
          @if (button() !== "none") {
            <button [disabled]="button() === 'disabled'">Edit</button>
          }
        </td></tr></tbody></table>
      </div>`,
      { hostProps: { button } },
    );
    resize({ scrollWidth: 500 });
    expectStop();
    const show = async (state: "none" | "shown" | "disabled") => {
      button.set(state);
      spectator.detectChanges();
      await Promise.resolve();
      spectator.detectChanges();
    };
    await show("shown");
    expectNoStop();
    await show("disabled");
    expectStop();
    await show("shown");
    expectNoStop();
    await show("none");
    expectStop();
  });
});
