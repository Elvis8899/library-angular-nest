import { MatIcon } from "@angular/material/icon";
import {
  createHostFactory,
  screenSizeTesting,
  SpectatorHost,
  textOf,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService } from "@ngx-translate/core";
import { PageHeaderComponent } from "./pageHeader.component";
import { PageMoreDirective } from "./pageMore.directive";

describe("PageHeaderComponent", () => {
  let spectator: SpectatorHost<PageHeaderComponent>;
  const screenSize = screenSizeTesting();
  const printed = vi.fn();
  const createHost = createHostFactory({
    providers: [provideTranslateService(), screenSize.provider],
    component: PageHeaderComponent,
    imports: [MatIcon, PageMoreDirective],
  });

  const withActions = () =>
    createHost(
      `<app-page-header title="books.title">
        <ng-container pageActions>
          <button (click)="print()" name="print" appPageMore>
            <mat-icon>print</mat-icon>
            Imprimir   tudo
          </button>
          <button disabled name="import" appPageMore>Importar</button>
          <button name="create">Novo</button>
        </ng-container>
      </app-page-header>`,
      { hostProps: { print: printed } },
    );
  const shown = (name: string) =>
    spectator.get(`button[name='${name}']`).style.display !== "none";
  const items = () =>
    spectator.queryAll<HTMLButtonElement>("[mat-menu-item]", { root: true });

  beforeEach(() => {
    screenSize.small(false);
    printed.mockReset();
  });

  it("Should show the title and the projected actions", () => {
    // Act
    spectator = createHost(
      `<app-page-header title="books.title">
        <button pageActions name="create">Create</button>
      </app-page-header>`,
    );
    // Assert
    expect(spectator.query("h1")).toHaveText("books.title");
    expect(spectator.query(".subtitle")).not.toExist();
    // Not the native tooltip, which would show the key
    expect(spectator.element).not.toHaveAttribute("title");
    expect(spectator.query(".actions button[name='create']")).toExist();
  });

  it("Should show the subtitle when given", () => {
    // Act
    spectator = createHost(
      `<app-page-header title="books.title" subtitle="books.subtitle" />`,
    );
    // Assert
    expect(spectator.query(".subtitle")).toHaveText("books.subtitle");
    expect(spectator.query("app-info-hint")).not.toExist();
  });

  it("Should put the hint after the subtitle", () => {
    // Act
    spectator = createHost(
      `<app-page-header title="books.title" subtitle="books.subtitle" hint="common.close" />`,
    );
    // Assert
    expect(spectator.query(".subtitle app-info-hint")).toExist();
    expect(spectator.query("h1 app-info-hint")).not.toExist();
  });

  it("Should put the hint after the title without a subtitle", () => {
    // Act
    spectator = createHost(
      `<app-page-header title="books.title" hint="common.close" />`,
    );
    // Assert
    expect(spectator.query("h1 app-info-hint")).toExist();
  });

  it("Should keep the secondary actions in the row on a larger screen", () => {
    // Act
    spectator = withActions();
    // Assert
    expect(spectator.query("button[name='moreActions']")).not.toExist();
    expect(shown("print")).toBe(true);
  });

  it("Should list a phone's secondary actions in the ⋮ menu, each clicking its button", () => {
    // Arrange
    screenSize.small();
    spectator = withActions();
    // Assert
    expect(shown("print")).toBe(false);
    expect(shown("create")).toBe(true);
    // Act
    spectator.click("button[name='moreActions']");
    // Assert
    expect(items().map(textOf)).toEqual(["print Imprimir tudo", "Importar"]);
    expect(spectator.query("mat-icon", { within: items()[0] })).toHaveText(
      "print",
    );
    expect(spectator.query("mat-icon", { within: items()[1] })).not.toExist();
    expect(items()[1]).toBeDisabled();
    // Act
    spectator.click(items()[0]);
    // Assert
    expect(printed).toHaveBeenCalledTimes(1);
  });

  it("Should take a button disabled through aria-disabled as disabled", () => {
    // Arrange
    screenSize.small();
    spectator = createHost(
      `<app-page-header title="books.title">
        <button aria-disabled="true" pageActions appPageMore>Importar</button>
      </app-page-header>`,
    );
    // Act
    spectator.click("button[name='moreActions']");
    // Assert
    expect(items()[0]).toBeDisabled();
  });
});
