import {
  ActivatedRouteSnapshot,
  ChildrenOutletContexts,
  Event,
  NavigationEnd,
  NavigationStart,
  Router,
  RouterStateSnapshot,
} from "@angular/router";
import { BrowserLogin } from "@elvis8899/kit-angular";
import {
  createInjectionContextFactory,
  SpectatorInjectionContext,
} from "@elvis8899/kit-angular-testing";
import { Observable, of, Subject } from "rxjs";
import { ConfirmDialog } from "../dialogs/confirmDialog/confirm.dialog.component";
import { HeldBackStrategy } from "./heldBack.strategy";
import {
  type HasUnsavedChanges,
  unsavedChangesGuard,
  UnsavedPage,
} from "./unsavedPage";

describe("unsavedChangesGuard", () => {
  let spectator: SpectatorInjectionContext;
  const confirm = vi.fn(() => of(false));
  const createInjectionContext = createInjectionContextFactory({
    providers: [{ provide: ConfirmDialog, useValue: { confirm } }],
  });

  const leave = (dirty: boolean | null) =>
    spectator.runInInjectionContext(() =>
      unsavedChangesGuard(
        dirty === null
          ? null
          : ({ hasUnsavedChanges: () => dirty } satisfies HasUnsavedChanges),
        {} as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
        {} as RouterStateSnapshot,
      ),
    );

  beforeEach(() => {
    spectator = createInjectionContext();
  });

  it("Should let a screen without unsaved changes go", () => {
    // Act
    const result = leave(false);
    // Assert
    expect(result).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("Should let a route that was never rendered go", () => {
    expect(leave(null)).toBe(true);
  });

  it("Should ask only while the login given lasts", () => {
    // Arrange
    let login: object | null = {};
    spectator = createInjectionContext({
      providers: [
        { provide: BrowserLogin, useValue: { current: () => login } },
      ],
    });
    // Act and assert
    expect(leave(true)).not.toBe(true);
    login = null;
    expect(leave(true)).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it("Should ask before dropping unsaved changes", () => {
    // Arrange
    const answers: boolean[] = [];
    // Act
    (leave(true) as Observable<boolean>).subscribe((answer) =>
      answers.push(answer),
    );
    // Assert
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "unsavedChanges.page",
        destructive: true,
      }),
    );
    expect(answers).toEqual([false]);
  });
});

describe("UnsavedPage", () => {
  const confirm = vi.fn((): Observable<boolean> => of(true));
  const goOn = vi.fn();
  const events = new Subject<Event>();
  const changedPage = { hasUnsavedChanges: () => true };
  // The layout's outlet, and the page's inside it
  const contexts = (...shown: unknown[]): object => ({
    getContext: () =>
      shown.length > 0
        ? {
            outlet: { isActivated: true, component: shown[0] },
            children: contexts(...shown.slice(1)),
          }
        : null,
  });
  const outlets = { getContext: vi.fn() };
  const createContext = createInjectionContextFactory({
    providers: [
      { provide: ConfirmDialog, useValue: { confirm } },
      { provide: HeldBackStrategy, useValue: { goOn } },
      { provide: Router, useValue: { events } },
      { provide: ChildrenOutletContexts, useValue: outlets },
    ],
  });
  const showing = (...shown: unknown[]) => {
    Object.assign(outlets, contexts(...shown));
    return createContext().inject(UnsavedPage);
  };

  it.each([
    ["a changed page in the layout", [{}, changedPage], true],
    [
      "one with nothing changed",
      [{}, { hasUnsavedChanges: () => false }],
      false,
    ],
    ["a page that tells no changes", [{}, {}], false],
    ["no page", [], false],
  ])("Should tell whether the page is changed: %s", (_, shown, changed) => {
    expect(showing(...shown).isChanged()).toBe(changed);
  });

  it("Should stay when Back's question is refused", () => {
    // Arrange
    const answer = new Subject<boolean>();
    confirm.mockReturnValue(answer);
    const page = showing({}, changedPage);
    // Act
    page.askOnBack();
    // Assert
    expect(page.isAsking).toBe(true);
    // Act
    answer.next(false);
    // Assert
    expect(page.isAsking).toBe(false);
    expect(page.isDiscarded(changedPage)).toBe(false);
    expect(goOn).not.toHaveBeenCalled();
  });

  it("Should go on once agreed, the guard asking no more until it's left", () => {
    // Arrange
    Object.assign(outlets, contexts({}, changedPage));
    const spectator = createContext();
    const page = spectator.inject(UnsavedPage);
    // Act
    page.askOnBack();
    events.next(new NavigationStart(1, "/account"));
    // Assert
    expect(goOn).toHaveBeenCalledTimes(1);
    expect(page.isDiscarded(changedPage)).toBe(true);
    expect(
      spectator.runInInjectionContext(() =>
        unsavedChangesGuard(
          changedPage,
          {} as ActivatedRouteSnapshot,
          {} as RouterStateSnapshot,
          {} as RouterStateSnapshot,
        ),
      ),
    ).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(1);
    // Act
    events.next(new NavigationEnd(1, "/account", "/account"));
    // Assert
    expect(page.isDiscarded(changedPage)).toBe(false);
  });
});
