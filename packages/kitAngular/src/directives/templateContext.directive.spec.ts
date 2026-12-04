import { NgTemplateOutlet } from "@angular/common";
import { Component } from "@angular/core";
import { createComponentFactory } from "@elvis8899/kit-angular-testing";
import {
  templateContext,
  TemplateContextDirective,
} from "./templateContext.directive";

@Component({
  imports: [NgTemplateOutlet, TemplateContextDirective],
  template: `
    <ng-template #row [appTemplateContext]="rowContext" let-name>
      <span class="name">{{ name.toUpperCase() }}</span>
    </ng-template>
    <ng-container *ngTemplateOutlet="row; context: { $implicit: 'ana' }" />
  `,
})
class TypedTemplateHostComponent {
  readonly rowContext = templateContext<{ $implicit: string }>();
}

describe("TemplateContextDirective", () => {
  const createComponent = createComponentFactory(TypedTemplateHostComponent);

  it("Should leave the template as it is, its context typed", () => {
    const spectator = createComponent();

    expect(spectator.component.rowContext).toBeNull();
    expect(spectator.query(".name")).toHaveText("ANA");
  });
});
