import { ApplicationRef, Component, inject } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { provideRouter } from "@angular/router";
import {
  createServiceFactory,
  type SpectatorService,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService } from "@ngx-translate/core";
import { OpenDialogs } from "./openDialogs";
import { provideUnsavedChanges } from "./unsavedChanges";

@Component({ template: `<input class="ng-dirty" aria-busy="true" />` })
class ChangedDialogComponent {}

@Component({ template: `<input class="ng-dirty" />` })
class TellingDialogComponent {
  private readonly _dialog = inject(MatDialog);
  hasUnsavedChanges() {
    return this._dialog.openDialogs.length > 1;
  }
}

describe("OpenDialogs", () => {
  let spectator: SpectatorService<OpenDialogs>;
  const createService = createServiceFactory({
    service: OpenDialogs,
    providers: [
      provideRouter([]),
      provideTranslateService(),
      provideUnsavedChanges({ layers: [".panel"] }),
    ],
  });

  beforeEach(() => {
    spectator = createService();
  });

  it("Should tell a dialog's changes and its save by what it shows", () => {
    const ref = spectator.inject(MatDialog).open(ChangedDialogComponent);
    spectator.inject(ApplicationRef).tick();
    expect(spectator.service.isChanged(ref)).toBe(true);
    expect(spectator.service.isSaving(ref)).toBe(true);
  });

  it("Should go by what the dialog answers where it tells its changes", () => {
    const dialog = spectator.inject(MatDialog);
    const ref = dialog.open(TellingDialogComponent);
    expect(spectator.service.isChanged(ref)).toBe(false);
    expect(spectator.service.isSaving(ref)).toBe(false);
    dialog.open(TellingDialogComponent);
    expect(spectator.service.isChanged(ref)).toBe(true);
  });

  describe("closeLayer", () => {
    const keys = vi.fn<(event: KeyboardEvent) => void>();
    const shown: HTMLElement[] = [];
    const show = (tag: string, className = "") => {
      const element = document.createElement(tag);
      element.className = className;
      document.body.append(element);
      shown.push(element);
    };

    beforeEach(() => {
      document.body.addEventListener("keydown", keys);
    });
    afterEach(() => {
      document.body.removeEventListener("keydown", keys);
      shown.splice(0).forEach((element) => {
        element.remove();
      });
    });

    it.each(["mat-mdc-menu-panel", "panel"])(
      "Should send Escape to a .%s on top",
      (layer) => {
        show("mat-dialog-container");
        show("div", layer);
        expect(spectator.service.closeLayer()).toBe(true);
        expect(keys.mock.lastCall?.[0].key).toBe("Escape");
      },
    );

    it("Should leave one under a dialog as it is", () => {
      show("div", "panel");
      show("mat-dialog-container");
      expect(spectator.service.closeLayer()).toBe(false);
      expect(keys).not.toHaveBeenCalled();
    });
  });
});
