import {
  provideHttpClient,
  withInterceptors,
  withXhr,
} from "@angular/common/http";
import {
  ApplicationConfig,
  enableProdMode,
  inject,
  provideAppInitializer,
  provideZonelessChangeDetection,
} from "@angular/core";
import { MatPaginatorIntl } from "@angular/material/paginator";
import { MAT_SELECT_CONFIG } from "@angular/material/select";
import {
  PreloadAllModules,
  provideRouter,
  RouteReuseStrategy,
  withEnabledBlockingInitialNavigation,
  withInMemoryScrolling,
  withPreloading,
  withRouterConfig,
} from "@angular/router";
import { provideServiceWorker } from "@angular/service-worker";
import { routes } from "@app/pages/pages.routes";
import { CredentialsService } from "@app/services/credentials.service";
import { LiveUpdatesService } from "@app/services/liveUpdates.service";
import { NotificationService } from "@app/services/notification.service";
import { AppUpdateService } from "@app/services/update.service";
import { I18nService } from "@app/shared/i18n/i18n.service";
import { kitTexts, money } from "@app/shared/i18n/kitTexts";
import "@app/shared/i18n/locales";
import { apiInterceptors } from "@app/shared/interceptors/apiInterceptors";
import {
  BrowserLogin,
  ErrorNotifier,
  ExplicitRouteReuseStrategy,
  LiveChanges,
  Logger,
  Notifier,
  ThemeService,
} from "@elvis8899/kit-angular";
import { provideUnsavedChanges } from "@elvis8899/kit-angular/dialogs";
import { provideTranslations } from "@elvis8899/kit-angular/i18n";
import { TranslatedPaginatorIntl } from "@elvis8899/kit-angular/paginator";
import { environment } from "@env/environment";

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideTranslations(),
    kitTexts,
    money,
    // provideServiceWorker is required for Angular's service workers
    provideServiceWorker("ngsw-worker.js", {
      enabled: environment.production,
      scope: "/",
      registrationStrategy: "registerWhenStable:30000",
    }),
    // provideRouter is required for Angular's router with additional configuration
    provideRouter(
      routes,
      withRouterConfig({
        onSameUrlNavigation: "reload",
        paramsInheritanceStrategy: "always",
      }),
      withEnabledBlockingInitialNavigation(),
      withInMemoryScrolling({
        scrollPositionRestoration: "enabled",
        anchorScrolling: "enabled",
      }),
      withPreloading(PreloadAllModules),
    ),

    provideAppInitializer(() => {
      const i18n = inject(I18nService);
      // Applies a stored light or dark choice before the first page renders
      inject(ThemeService);
      inject(AppUpdateService);
      if (environment.production) {
        enableProdMode();
        // Setup logger
        Logger.enableProductionMode();
      }
      // The saved language's texts, before the first page renders
      return i18n.ready;
    }),
    // provideHttpClient is required for Angular's HttpClient with additional configuration, which includes interceptors from DI (dependency injection) , means to use class based interceptors
    provideHttpClient(withXhr(), withInterceptors(apiInterceptors)),
    // The paginators' labels in the selected language
    { provide: MatPaginatorIntl, useClass: TranslatedPaginatorIntl },
    // A null option ("Todos", "—") shows its label when chosen; by default
    // mat-select treats null as nothing chosen, blank
    {
      provide: MAT_SELECT_CONFIG,
      useValue: { canSelectNullableOptions: true },
    },
    // Changes not saved are asked about before a dialog or a page drops
    // them, also on Back, which closes the phone's menu first; a login that
    // ended asks nothing
    provideUnsavedChanges({ layers: [".scrim"] }),
    { provide: BrowserLogin, useExisting: CredentialsService },
    // Where the kit's saves and loads show their messages, and what tells
    // a screen's data to load again
    { provide: Notifier, useExisting: NotificationService },
    { provide: LiveChanges, useExisting: LiveUpdatesService },
    { provide: ErrorNotifier, useExisting: NotificationService },
    {
      provide: RouteReuseStrategy,
      useClass: ExplicitRouteReuseStrategy,
    },
  ],
};
