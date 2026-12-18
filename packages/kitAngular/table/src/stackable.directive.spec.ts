import { BreakpointObserver, BreakpointState } from "@angular/cdk/layout";
import { signal } from "@angular/core";
import {
  createDirectiveFactory,
  SpectatorDirective,
} from "@elvis8899/kit-angular-testing";
import { BehaviorSubject } from "rxjs";
import { StackableDirective } from "./stackable.directive";

describe("StackableDirective", () => {
  let spectator: SpectatorDirective<StackableDirective>;
  const breakpoints = new BehaviorSubject<BreakpointState>({
    matches: true,
    breakpoints: {},
  });
  const rows = signal(["Mogno"]);
  const stackBelow = signal(0);
  const createDirective = createDirectiveFactory({
    directive: StackableDirective,
    providers: [
      {
        provide: BreakpointObserver,
        useValue: { observe: () => breakpoints },
      },
    ],
  });

  // happy-dom lays nothing out: the table's and its box's widths are set
  const widths = (table: number, box: number) => {
    const element = spectator.get("table");
    Object.defineProperty(element, "offsetWidth", {
      configurable: true,
      value: table,
    });
    Object.defineProperty(element.parentElement, "clientWidth", {
      configurable: true,
      value: box,
    });
  };
  const table = () => spectator.get("table");
  const cells = (selector: string) =>
    spectator
      .queryAll<HTMLTableCellElement>(selector)
      .map((cell) => cell.dataset["label"] ?? null);
  // As the browser tells it: the box followed has another width
  const followed = new Map<Element, () => void>();
  const resize = () => {
    followed.forEach((tell) => {
      tell();
    });
  };

  beforeEach(() => {
    followed.clear();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private readonly _tell: () => void) {}
        observe(box: Element) {
          followed.set(box, this._tell);
        }
        disconnect() {
          followed.clear();
        }
      },
    );
    breakpoints.next({ matches: true, breakpoints: {} });
    rows.set(["Mogno"]);
    stackBelow.set(0);
    spectator = createDirective(
      `<div>
        <table appStackable [stackBelow]="stackBelow()" class="data-table">
          <thead>
            <tr><th colspan="2">Lote</th><th></th></tr>
            <tr><th>Tipo</th><th> Peças </th><th><span class="visually-hidden">Ações</span></th></tr>
          </thead>
          <tbody>
            <tr><td colspan="3">30/10/2026</td></tr>
            @for (row of rows(); track row) {
              <tr><td>{{ row }}</td><td>60</td><td><button>Editar</button></td></tr>
            }
          </tbody>
          <tfoot><tr><td>Total</td><td>60</td><td></td></tr></tfoot>
        </table>
      </div>`,
      { hostProps: { rows, stackBelow } },
    );
    spectator.detectChanges();
  });

  // The worker's later spec files would get this stand-in otherwise
  afterEach(() => vi.unstubAllGlobals());

  it("Should name each cell after its column, but for those spanning columns or of a column without a shown name", () => {
    // Assert
    expect(cells("tbody td")).toEqual([null, "Tipo", "Peças", null]);
    expect(cells("tfoot td")).toEqual(["Tipo", "Peças", null]);
  });

  it("Should name the cells of rows added later", async () => {
    // Act
    rows.set(["Mogno", "Pinho"]);
    spectator.detectChanges();
    await Promise.resolve();
    // Assert
    expect(cells("tbody td")).toEqual([
      null,
      "Tipo",
      "Peças",
      null,
      "Tipo",
      "Peças",
      null,
    ]);
  });

  it("Should stack a phone's table only while it's wider than its box", () => {
    // Arrange
    widths(500, 350);
    // Act
    resize();
    // Assert
    expect(table()).toHaveClass("stacked");
    // Act
    widths(340, 350);
    resize();
    // Assert
    expect(table()).not.toHaveClass("stacked");
  });

  it("Should keep the table on a larger screen", () => {
    // Arrange
    widths(1500, 1200);
    resize();
    expect(table()).toHaveClass("stacked");
    // Act
    breakpoints.next({ matches: false, breakpoints: {} });
    spectator.detectChanges();
    // Assert
    expect(table()).not.toHaveClass("stacked");
  });

  it("Should stack one that fits, on any screen, below the width it asks for", () => {
    // Arrange
    breakpoints.next({ matches: false, breakpoints: {} });
    stackBelow.set(900);
    spectator.detectChanges();
    widths(680, 680);
    // Act
    resize();
    // Assert
    expect(table()).toHaveClass("stacked");
    // Act
    widths(900, 900);
    resize();
    // Assert
    expect(table()).not.toHaveClass("stacked");
  });

  it("Should keep its cards while its tab is hidden, and measure it again once shown", () => {
    // Arrange
    widths(500, 350);
    resize();
    // Act
    widths(0, 0);
    resize();
    // Assert
    expect(table()).toHaveClass("stacked");
    // Act
    widths(500, 600);
    resize();
    // Assert
    expect(table()).not.toHaveClass("stacked");
  });

  it("Should leave the cells of a table without a header unnamed", () => {
    // Arrange
    spectator.get("thead", { within: table() }).remove();
    // Act
    resize();
    // Assert
    expect(cells("tbody td")).toEqual([null, null, null, null]);
  });

  it("Should keep a table taken out of the page as it is", () => {
    // Arrange
    const element = table();
    element.remove();
    // Act
    resize();
    // Assert
    expect(element).not.toHaveClass("stacked");
  });

  it("Should stop following its box once destroyed", () => {
    // Arrange
    widths(500, 350);
    spectator.fixture.destroy();
    // Act
    resize();
    // Assert
    expect(table()).not.toHaveClass("stacked");
  });
});
