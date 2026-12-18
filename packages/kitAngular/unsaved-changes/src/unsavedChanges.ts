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
import { catchError, EMPTY, exhaustMap, filter, from, take } from "rxjs";
import { DIALOGS_CHUNK } from "./dialogsChunk";

const log = new Logger("UnsavedChanges");

/**
 * `/dialogs`' `provideUnsavedChanges`, for an app whose first bundle opens
 * no dialog: the same question before what a person changed is dropped, in a
 * dialog, on a page or on Back, its dialog and Material's loaded after the
 * first page. Until then Back closes the open layers alone. Should they not
 * load, each page opened tries again.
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
      inject(Router)
        .events.pipe(
          filter((event) => event instanceof NavigationEnd),
          exhaustMap(() =>
            from(loadDialogs()).pipe(
              catchError((error: unknown) => {
                log.error("The dialogs didn't load", error);
                return EMPTY;
              }),
            ),
          ),
          take(1),
          takeUntilDestroyed(inject(DestroyRef)),
        )
        .subscribe((dialogs) => {
          runInInjectionContext(injector, dialogs.ɵkeepDialogChanges);
        });
    }),
  ]);
