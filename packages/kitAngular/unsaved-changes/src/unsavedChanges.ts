import { LocationStrategy } from "@angular/common";
import {
  DestroyRef,
  EnvironmentInjector,
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
  runInInjectionContext,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router } from "@angular/router";
import { Logger, ɵHeldBackStrategy } from "@elvis8899/kit-angular";
import { filter, switchMap, take } from "rxjs";
import { BrowserQuestion } from "./browserQuestion";
import { DIALOGS_CHUNK } from "./dialogsChunk";

const log = new Logger("UnsavedChanges");

/**
 * `/dialogs`' `provideUnsavedChanges`, for an app whose first bundle opens
 * no dialog: the same question before what a person changed is dropped, in a
 * dialog, on a page or on Back, its dialog and Material's loaded after the
 * first page. Until they load the browser's own `confirm()` asks it, in the
 * same words, and so it does in this tab from then on when they can't: a
 * browser never asks again for a chunk that failed, until the page reloads.
 */
export const provideUnsavedChanges = ({
  layers = [],
}: {
  layers?: readonly string[];
} = {}): EnvironmentProviders =>
  makeEnvironmentProviders([
    { provide: LocationStrategy, useExisting: ɵHeldBackStrategy },
    provideEnvironmentInitializer(() => {
      inject(ɵHeldBackStrategy).layers = layers;
      const injector = inject(EnvironmentInjector);
      const loadDialogs = inject(DIALOGS_CHUNK);
      const destroyRef = inject(DestroyRef);
      const stopAsking = inject(BrowserQuestion).start();
      destroyRef.onDestroy(stopAsking);
      inject(Router)
        .events.pipe(
          filter((event) => event instanceof NavigationEnd),
          take(1),
          switchMap(() => loadDialogs()),
          takeUntilDestroyed(destroyRef),
        )
        .subscribe({
          next: (dialogs) => {
            stopAsking();
            runInInjectionContext(injector, dialogs.ɵkeepDialogChanges);
          },
          error: (error: unknown) => {
            log.error("The dialogs didn't load: the browser asks", error);
          },
        });
    }),
  ]);
