import { Component, input, InputSignal } from "@angular/core";
import { MatIcon } from "@angular/material/icon";
import type { TextKey, TextParams } from "@elvis8899/kit-angular";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { TranslatePipe } from "@ngx-translate/core";
import { HintDirective } from "../directives/hint.directive";

/**
 * A small ⓘ beside a title, a column's heading or a field whose words are
 * jargon: a click, a tap, hover or keyboard focus opens a short explanation
 * (`appHint`), so a long gray paragraph under a title can shrink to one
 * line. A click opens only the hint, stopping there, so an ⓘ in a field's
 * suffix doesn't open its select. The text is a key, with its placeholders'
 * values in `params`:
 *
 *   <h2>{{ "books.queue.title" | translate }}
 *     <app-info-hint text="books.queue.help" /></h2>
 */
@Component({
  selector: "app-info-hint",
  // Only its hint opens: not the select or the card it sits in
  host: { "(click)": "$event.stopPropagation()" },
  template: `<button
    [appHint]="text() | translate: params()"
    [attr.aria-label]="texts.moreInfo | translate"
    class="info-hint"
    name="infoHint"
    type="button"
  >
    <mat-icon>info_outline</mat-icon>
  </button>`,
  styleUrl: "./infoHint.component.scss",
  imports: [HintDirective, MatIcon, TranslatePipe],
})
export class InfoHintComponent {
  protected readonly texts = injectKitTexts();
  readonly text: InputSignal<TextKey> = input.required<TextKey>();
  // What the text's placeholders take
  readonly params = input<TextParams>();
}
