import {
  Component,
  computed,
  effect,
  input,
  InputSignal,
  model,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIcon } from "@angular/material/icon";
import { MatInput } from "@angular/material/input";
import type { TextKey } from "@elvis8899/kit-angular";
import { TranslatePipe } from "@ngx-translate/core";

/**
 * A list's search field: outlined, with the search icon, its label and an
 * example as placeholder, the browser's clear button, and no room under it
 * for hints. A screen's signal binds `[(text)]`, a form its `[control]`; the
 * screen filters with `matchesWords`, or asks the API. It grows in a row of
 * filters; a screen sets its `flex` with a class.
 *
 *   <app-search-field [(text)]="search" label="books.search" />
 */
@Component({
  selector: "app-search-field",
  template: `<mat-form-field appearance="outline" subscriptSizing="dynamic">
    <mat-label>{{ label() | translate }}</mat-label>
    <mat-icon matPrefix>search</mat-icon>
    <input
      [formControl]="formControl()"
      [name]="name()"
      [placeholder]="placeholder() ?? '' | translate"
      autocomplete="off"
      matInput
      type="search"
    />
  </mat-form-field>`,
  styles: `
    :host {
      display: block;
      flex: 1 1 280px;
      min-width: 0;
    }

    mat-form-field {
      width: 100%;
    }
  `,
  imports: [
    MatFormFieldModule,
    MatIcon,
    MatInput,
    ReactiveFormsModule,
    TranslatePipe,
  ],
})
export class SearchFieldComponent {
  readonly label: InputSignal<TextKey> = input.required<TextKey>();
  // An example of what can be searched
  readonly placeholder: InputSignal<TextKey | undefined> = input<TextKey>();
  // The input's name, for the specs
  readonly name = input("search");

  // A form's control, or else the text bound
  readonly control = input<FormControl<string>>();
  readonly text = model("");

  private readonly _own = new FormControl("", { nonNullable: true });
  readonly formControl = computed(() => this.control() ?? this._own);

  constructor() {
    effect(() => {
      const text = this.text();
      if (text !== this._own.value)
        this._own.setValue(text, { emitEvent: false });
    });
    this._own.valueChanges.pipe(takeUntilDestroyed()).subscribe((text) => {
      // A search isn't a change to save: a dialog asks about a dirty field
      this._own.markAsPristine();
      this.text.set(text);
    });
  }
}
