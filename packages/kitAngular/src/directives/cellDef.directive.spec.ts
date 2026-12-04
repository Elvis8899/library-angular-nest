import { Component, viewChild } from "@angular/core";
import { createComponentFactory } from "@elvis8899/kit-angular-testing";
import { CellDefDirective } from "./cellDef.directive";

@Component({
  imports: [CellDefDirective],
  template: `<ng-template matCellDef [matCellDefDataSource]="rows" let-row>
    {{ row.name }}
  </ng-template>`,
})
class TypedCellHostComponent {
  readonly rows = [{ name: "Ana" }];
  readonly cell = viewChild.required(CellDefDirective);
}

describe("CellDefDirective", () => {
  const createComponent = createComponentFactory(TypedCellHostComponent);

  it("Should take the table's data, only to type its rows", () => {
    const spectator = createComponent();
    expect(spectator.component.cell().matCellDefDataSource()).toEqual([
      { name: "Ana" },
    ]);
  });
});
