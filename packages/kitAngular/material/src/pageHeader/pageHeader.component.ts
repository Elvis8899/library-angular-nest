import {
  Component,
  computed,
  contentChildren,
  input,
  InputSignal,
} from "@angular/core";
import { MatIconButton } from "@angular/material/button";
import { MatIcon } from "@angular/material/icon";
import {
  MatMenu,
  MatMenuContent,
  MatMenuItem,
  MatMenuTrigger,
} from "@angular/material/menu";
import type { TextKey, TextParams } from "@elvis8899/kit-angular";
import { injectIsSmallScreen } from "@elvis8899/kit-angular";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { TranslatePipe } from "@ngx-translate/core";
import { InfoHintComponent } from "../infoHint/infoHint.component";
import { PageMoreDirective } from "./pageMore.directive";

/**
 * A page's title, with an optional subtitle and the page's actions (buttons
 * projected with the `pageActions` attribute) on the right. On a phone the
 * actions marked `appPageMore` move into a ⋮ menu, so the toolbar doesn't push
 * the page's content below the first screen. A `hint` (a key) is an ⓘ after
 * the subtitle with the rest of what the page is for, so the subtitle stays
 * one line.
 */
@Component({
  selector: "app-page-header",
  // The title input's key would otherwise stay as the element's native
  // title, a tooltip over the whole component
  host: { "[attr.title]": "null" },
  templateUrl: "./pageHeader.component.html",
  styleUrl: "./pageHeader.component.scss",
  imports: [
    InfoHintComponent,
    MatIcon,
    MatIconButton,
    MatMenu,
    MatMenuContent,
    MatMenuItem,
    MatMenuTrigger,
    TranslatePipe,
  ],
})
export class PageHeaderComponent {
  protected readonly texts = injectKitTexts();
  readonly title: InputSignal<TextKey> = input.required<TextKey>();
  // What the title's placeholders take (a record's number)
  readonly titleParams = input<TextParams>();
  readonly subtitle: InputSignal<TextKey | undefined> = input<TextKey>();
  readonly hint: InputSignal<TextKey | undefined> = input<TextKey>();

  // The compiler wraps the query's argument in a function that only runs
  // outside tests, so coverage would count it as missed
  /* v8 ignore start */
  readonly more = contentChildren(PageMoreDirective, { descendants: true });
  /* v8 ignore stop */
  private readonly _isSmallScreen = injectIsSmallScreen();
  readonly folded = computed(
    () => this._isSmallScreen() && this.more().length > 0,
  );
}
