import { signal } from "@angular/core";
import {
  createHostFactory,
  SpectatorHost,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService } from "@ngx-translate/core";
import { RowAction, RowActionsComponent } from "./rowActions.component";

interface Row {
  id: string;
  active: boolean;
}

describe("RowActionsComponent", () => {
  let spectator: SpectatorHost<RowActionsComponent<Row>>;
  const edit = vi.fn();
  const remove = vi.fn();
  const removes = signal(true);
  const actions: RowAction<Row>[] = [
    { name: "edit", icon: "edit", label: "common.save", run: edit },
    {
      name: "remove",
      icon: "delete",
      label: "common.cancel",
      run: remove,
      shown: (row) => row.active && removes(),
    },
  ];
  const createHost = createHostFactory({
    component: RowActionsComponent<Row>,
    providers: [provideTranslateService()],
  });
  const open = () => {
    spectator.click("button[name='more']");
    return spectator.queryAll<HTMLElement>("[mat-menu-item]", {
      within: spectator.queryAll(".mat-mdc-menu-panel", { root: true }).at(-1),
    });
  };
  const host = (row: Row) =>
    createHost(`<app-row-actions [actions]="actions" [row]="row" />`, {
      hostProps: { actions, row },
    });

  beforeEach(() => {
    removes.set(true);
  });

  it("Should label its button and run the item picked with the row", () => {
    // Arrange
    const row = { id: "a", active: true };
    spectator = host(row);
    // Assert
    expect(spectator.query("button[name='more']")).toHaveAttribute(
      "aria-label",
      "common.moreActions",
    );
    // Act
    const items = open();
    // Assert
    expect([...items].map((item) => item.getAttribute("name"))).toEqual([
      "edit",
      "remove",
    ]);
    expect(items[1]).toContainText("common.cancel");
    // Act
    spectator.click(items[1]);
    // Assert
    expect(remove).toHaveBeenCalledWith(row);
    expect(edit).not.toHaveBeenCalled();
  });

  it("Should leave out the items not shown for the row", () => {
    // Arrange
    spectator = host({ id: "b", active: false });
    // Act
    const items = open();
    // Assert
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveAttribute("name", "edit");
  });
});
