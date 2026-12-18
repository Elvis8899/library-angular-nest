import { Component, input, InputSignal } from "@angular/core";
import { MatProgressBar } from "@angular/material/progress-bar";
import type { TextKey } from "@elvis8899/kit-angular";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { TranslatePipe } from "@ngx-translate/core";

/** What `*appLoaded` shows instead of its content: the progress bar while
 * it loads, else the message (that it failed, or that there's nothing). */
@Component({
  selector: "app-load-state",
  templateUrl: "./loadState.component.html",
  styleUrl: "./loadState.component.scss",
  imports: [MatProgressBar, TranslatePipe],
})
export class LoadStateComponent {
  readonly message: InputSignal<TextKey | null> = input<TextKey | null>(null);
  protected readonly texts = injectKitTexts();
}
