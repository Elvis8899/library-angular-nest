import { Component, signal } from "@angular/core";
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from "@angular/forms";
import { MatAutocompleteTrigger } from "@angular/material/autocomplete";
import { MatCheckbox } from "@angular/material/checkbox";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInput } from "@angular/material/input";
import {
  createComponentFactory,
  Spectator,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService } from "@ngx-translate/core";
import { injectShowFirstInvalid } from "./firstInvalid";
import { SearchSelectComponent } from "./searchSelect/searchSelect.component";
import { SuggestionsComponent } from "./suggestions/suggestions.component";

@Component({
  template: `
    <!-- The form bound around a part of it that's all right -->
    <div [formGroup]="form"><input formControlName="note" name="note" /></div>
    <div [formGroup]="form">
      <mat-form-field>
        <input
          [matAutocomplete]="names.panel()"
          formControlName="name"
          matInput
          name="name"
        />
        <app-suggestions
          #names
          [control]="form.controls.name"
          [values]="['Ana', 'Davi']"
        />
      </mat-form-field>
      <app-search-select
        [control]="form.controls.area"
        label="common.save"
        name="area"
      />
      <mat-checkbox formControlName="agreed" name="agreed" />
      <div formGroupName="line">
        <input formControlName="qty" name="qty" />
        <input
          [attr.data-invalid]="over() ? '' : null"
          formControlName="more"
          name="more"
        />
      </div>
      <p formGroupName="empty"></p>
    </div>
  `,
  imports: [
    MatAutocompleteTrigger,
    MatCheckbox,
    MatFormFieldModule,
    MatInput,
    ReactiveFormsModule,
    SearchSelectComponent,
    SuggestionsComponent,
  ],
})
class FormComponent {
  readonly over = signal(false);
  readonly form = new FormGroup({
    note: new FormControl(""),
    name: new FormControl("", Validators.required),
    area: new FormControl<string | null>(null, Validators.required),
    agreed: new FormControl(false, Validators.requiredTrue),
    line: new FormGroup({ qty: new FormControl(1), more: new FormControl(1) }),
    empty: new FormGroup({}),
  });
  readonly show = injectShowFirstInvalid();
}

describe("injectShowFirstInvalid", () => {
  let spectator: Spectator<FormComponent>;
  const scroll = vi.fn<Element["scrollIntoView"]>();
  const createComponent = createComponentFactory({
    component: FormComponent,
    providers: [provideTranslateService()],
  });

  const show = () => {
    spectator.component.show();
    spectator.detectChanges();
  };
  const form = () => spectator.component.form;
  const scrolledTo = () => scroll.mock.contexts.at(-1);

  beforeEach(() => {
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(scroll);
    spectator = createComponent();
  });

  afterEach(() => vi.restoreAllMocks());

  it("Should scroll to the first invalid field, with its label and error, and focus it", () => {
    // Act
    show();
    // Assert
    const name = spectator.get("input[name='name']");
    expect(document.activeElement).toBe(name);
    expect(scrolledTo()).toBe(name.closest("mat-form-field"));
    expect(scroll).toHaveBeenCalledExactlyOnceWith({
      behavior: "smooth",
      block: "center",
    });
    expect(form().dirty).toBe(false);
  });

  it("Should focus a select without opening it, and a box's own input", () => {
    // Arrange
    form().controls.name.setValue("Ana");
    // Act
    show();
    // Assert
    const area = spectator.get("mat-select[name='area']");
    expect(document.activeElement).toBe(area);
    expect(scrolledTo()).toBe(area.closest("mat-form-field"));
    expect(spectator.query("mat-option", { root: true })).not.toExist();
    // Act
    form().controls.area.setValue("a1");
    show();
    // Assert
    expect(document.activeElement).toBe(
      spectator.get("mat-checkbox[name='agreed'] input"),
    );
    expect(scrolledTo()).toBe(spectator.get("mat-checkbox"));
  });

  describe("on a field with suggestions", () => {
    const name = () => spectator.get("input[name='name']");
    const suggested = () => spectator.texts("mat-option", { root: true });

    beforeEach(() => {
      show();
    });

    it("Should leave them closed, over the error they would cover", () => {
      expect(document.activeElement).toBe(name());
      expect(suggested()).toEqual([]);
    });

    it("Should open them on a tap", () => {
      spectator.click(name());
      expect(suggested()).toEqual(["Ana", "Davi"]);
    });

    it("Should open them as the person types", () => {
      spectator.typeInElement("d", name());
      expect(suggested()).toEqual(["Davi"]);
    });

    it("Should open them on an arrow", () => {
      // The autocomplete reads the key's code
      name().dispatchEvent(
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- Material's autocomplete reads the keyCode alone
        new KeyboardEvent("keydown", { key: "ArrowDown", keyCode: 40 }),
      );
      spectator.detectChanges();
      expect(suggested()).toEqual(["Ana", "Davi"]);
    });

    it("Should open them when the person comes back to the field", () => {
      name().blur();
      name().focus();
      spectator.detectChanges();
      expect(suggested()).toEqual(["Ana", "Davi"]);
    });
  });

  describe("with every field valid by itself", () => {
    beforeEach(() => {
      form().patchValue({ name: "Ana", area: "a1", agreed: true });
    });

    it("Should go to the field marked, or else to the first of the form", () => {
      // Arrange
      form().controls.line.setErrors({ over: true });
      // Act
      show();
      // Assert
      expect(document.activeElement).toBe(spectator.get("input[name='note']"));
      // Act
      spectator.component.over.set(true);
      show();
      // Assert
      expect(document.activeElement).toBe(spectator.get("input[name='more']"));
    });

    it("Should only scroll to a group with nothing to focus", () => {
      // Arrange
      form().controls.empty.setErrors({ none: true });
      // Act
      show();
      // Assert
      expect(scrolledTo()).toBe(spectator.get("p"));
      expect(document.activeElement).toBe(document.body);
    });

    it("Should do nothing when all is valid", () => {
      // Act
      show();
      // Assert
      expect(scroll).not.toHaveBeenCalled();
    });
  });

  it("Should not animate for who asks for less motion", () => {
    // Arrange
    const matchMedia = vi
      .spyOn(window, "matchMedia")
      .mockReturnValue({ matches: true } as MediaQueryList);
    // Act
    show();
    // Assert
    expect(matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
    expect(scroll).toHaveBeenCalledWith({ behavior: "auto", block: "center" });
  });
});
