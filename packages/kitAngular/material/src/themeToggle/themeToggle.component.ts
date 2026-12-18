import { Component, computed, inject } from "@angular/core";
import { MatIconButton } from "@angular/material/button";
import { MatIcon } from "@angular/material/icon";
import { MatMenu, MatMenuItem, MatMenuTrigger } from "@angular/material/menu";
import { MatTooltip } from "@angular/material/tooltip";
import {
  ThemePreference,
  themePreferences,
  ThemeService,
} from "@elvis8899/kit-angular";
import { injectKitTexts } from "@elvis8899/kit-angular/i18n";
import { TranslatePipe } from "@ngx-translate/core";

const preferenceIcons: Record<ThemePreference, string> = {
  auto: "brightness_auto",
  light: "light_mode",
  dark: "dark_mode",
};

/** Picks the theme: the system's, light or dark. */
@Component({
  selector: "app-theme-toggle",
  templateUrl: "./themeToggle.component.html",
  imports: [
    MatIconButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatTooltip,
    TranslatePipe,
  ],
})
export class ThemeToggleComponent {
  protected readonly texts = injectKitTexts().theme;
  readonly theme = inject(ThemeService);

  readonly preferences = themePreferences;
  readonly icons = preferenceIcons;
  readonly icon = computed(() => preferenceIcons[this.theme.preference()]);
}
