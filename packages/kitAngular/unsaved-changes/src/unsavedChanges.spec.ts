import { PlatformLocation } from "@angular/common";
import { ApplicationRef, Component } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { NavigationEnd, Router } from "@angular/router";
import { Logger } from "@elvis8899/kit-angular";
import {
  createServiceFactory,
  type SpectatorService,
} from "@elvis8899/kit-angular-testing";
import * as dialogs from "@elvis8899/kit-angular/dialogs";
import { provideTranslateService } from "@ngx-translate/core";
import { Subject } from "rxjs";
import { fakeHistory } from "../../src/testing/fakeHistory";
import { DIALOGS_CHUNK } from "./dialogsChunk";
import { provideUnsavedChanges } from "./unsavedChanges";

@Component({ template: `<input class="ng-dirty" />` })
class ChangedDialogComponent {}

@Component({ template: `<input />` })
class UnchangedDialogComponent {}

describe("provideUnsavedChanges, its dialogs loaded later", () => {
  let spectator: SpectatorService<MatDialog>;
  const browser = fakeHistory();
  const events = new Subject<NavigationEnd>();
  const createService = createServiceFactory({
    service: MatDialog,
    providers: [
      provideTranslateService(),
      { provide: Router, useValue: { events } },
      { provide: PlatformLocation, useValue: browser },
      provideUnsavedChanges({ layers: [".panel"] }),
    ],
  });

  const settle = async () => {
    spectator.inject(ApplicationRef).tick();
    await new Promise((resolve) => setTimeout(resolve));
    spectator.inject(ApplicationRef).tick();
  };
  const opened = async () => {
    events.next(new NavigationEnd(1, "/", "/"));
    await settle();
  };
  // With the chunk itself, which takes longer than a turn to load
  const navigated = async () => {
    await spectator.inject(DIALOGS_CHUNK)();
    await opened();
  };
  const question = () => document.querySelector("app-confirm-dialog");

  it("Should ask in the dialogs opened before and after they load", async () => {
    // Arrange
    spectator = createService();
    const before = spectator.service.open(ChangedDialogComponent);
    // Act
    await navigated();
    before.close();
    await settle();
    // Assert
    expect(question()).not.toBeNull();
    expect(spectator.service.openDialogs).toContain(before);
    // Act
    spectator.service.openDialogs.at(-1)?.close(false);
    await settle();
    const after = spectator.service.open(ChangedDialogComponent);
    await settle();
    after.close();
    await settle();
    // Assert
    expect(question()).not.toBeNull();
    expect(spectator.service.openDialogs).toContain(after);
  });

  it("Should let one with nothing changed, or a rule of its own, close", async () => {
    // Arrange
    spectator = createService();
    await navigated();
    const closePredicate = vi.fn(() => true);
    // Act
    spectator.service.open(UnchangedDialogComponent).close();
    spectator.service.open(ChangedDialogComponent, { closePredicate }).close();
    await settle();
    // Assert
    expect(closePredicate).toHaveBeenCalledOnce();
    expect(question()).toBeNull();
  });

  it("Should load them once, however many pages are opened", async () => {
    // Arrange
    const load = vi.fn(() => Promise.resolve(dialogs));
    spectator = createService({
      providers: [{ provide: DIALOGS_CHUNK, useValue: load }],
    });
    expect(load).not.toHaveBeenCalled();
    // Act
    await opened();
    await opened();
    // Assert
    expect(load).toHaveBeenCalledOnce();
  });

  it("Should try again on the next page when they don't load", async () => {
    // Arrange
    const error = vi.spyOn(Logger.prototype, "error").mockReturnValue();
    const load = vi
      .fn(() => Promise.resolve(dialogs))
      .mockRejectedValueOnce(new Error("offline"));
    spectator = createService({
      providers: [{ provide: DIALOGS_CHUNK, useValue: load }],
    });
    // Act
    await opened();
    const ref = spectator.service.open(ChangedDialogComponent);
    // Assert
    expect(error).toHaveBeenCalledOnce();
    // Act
    await opened();
    ref.close();
    await settle();
    // Assert
    expect(question()).not.toBeNull();
  });
});
