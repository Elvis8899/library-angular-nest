import { Component } from "@angular/core";
import { provideKitTexts } from "@elvis8899/kit-angular/i18n";
import {
  type RowAction,
  RowActionsComponent,
} from "@elvis8899/kit-angular/material";
import { provideTranslateService } from "@ngx-translate/core";
import { clickRowAction, rowActionNames } from "./rowActions";
import { createComponentFactory } from "./spectator";

const edit = vi.fn();

@Component({
  selector: "app-rows",
  template: `<div data-id="1">
      <app-row-actions [actions]="actions" [row]="1" />
    </div>
    <div data-id="2"><app-row-actions [actions]="actions" [row]="2" /></div>
    <div data-id="3"></div>`,
  imports: [RowActionsComponent],
})
class RowsComponent {
  readonly actions: RowAction<number>[] = [
    { name: "edit", icon: "edit", label: "edit", run: edit },
    {
      name: "remove",
      icon: "delete",
      label: "remove",
      run: vi.fn(),
      shown: (row) => row === 1,
    },
  ];
}

describe("rowActions", () => {
  const key = "x";
  const createComponent = createComponentFactory({
    component: RowsComponent,
    providers: [
      provideTranslateService(),
      provideKitTexts({
        noResults: key,
        save: key,
        confirm: key,
        cancel: key,
        back: key,
        close: key,
        moreActions: key,
        moreInfo: key,
        scrollableTable: key,
        searchSelect: { search: key, found: key, none: key, inactive: key },
        theme: { label: key, auto: key, light: key, dark: key },
        unsavedChanges: { title: key, page: key, dialog: key, discard: key },
        paginator: {
          itemsPerPage: key,
          nextPage: key,
          previousPage: key,
          firstPage: key,
          lastPage: key,
          empty: key,
          range: key,
        },
      }),
    ],
  });

  it("Should name what each row's menu offers, one after the other", () => {
    const spectator = createComponent();
    expect(rowActionNames(spectator, "[data-id='1']")).toEqual([
      "edit",
      "remove",
    ]);
    expect(rowActionNames(spectator, "[data-id='2']")).toEqual(["edit"]);
    expect(rowActionNames(spectator, "[data-id='3']")).toEqual([]);
  });

  it("Should pick one, by the row's element too", () => {
    const spectator = createComponent();
    clickRowAction(spectator, spectator.get("[data-id='2']"), "edit");
    expect(edit).toHaveBeenCalledWith(2);
  });

  it("Should say which row has no menu or no such action", () => {
    const spectator = createComponent();
    expect(() => {
      clickRowAction(spectator, "[data-id='3']", "edit");
    }).toThrow("No ⋮ (button[name='more']) in [data-id='3']");
    expect(() => {
      clickRowAction(spectator, spectator.get("[data-id='2']"), "remove");
    }).toThrow(`No "remove" in the ⋮ menu of <div`);
  });
});
