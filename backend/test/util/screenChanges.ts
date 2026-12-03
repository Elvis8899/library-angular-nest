import { UseCaseRun } from "@elvis8899/kit-server";
import { RESOURCE_CHANGED } from "@shared/domainEventPublisher/resourceChanged.event";

/** The commands that change no screen: sessions only. */
export const changesNoScreen: readonly string[] = [
  "LoginCommand",
  "LogoutCommand",
  "RefreshTokenCommand",
];

declare global {
  // The commands of the current test that succeeded without telling a
  // screen. Vitest runs a setup file again before each spec file (isolate:
  // false), as a new module, while the harnesses keep the instance they
  // first imported: on globalThis, both read and write the same list
  var silentCommands: string[] | undefined;
}

const silentOf = (): string[] => (globalThis.silentCommands ??= []);

/**
 * A command that succeeded must have published a resource.changed
 * (`changedRTE`), or the screens showing what it wrote stay stale; a branch
 * that writes nothing says so with nothingChangedRTE. Every command's
 * success path runs in some spec (coverage is 100%), so a forgotten one
 * fails there, after the test (setup file; UseCaseChecks calls it).
 */
export const screenChangeCheck = ({
  name,
  command,
  succeeded,
  published,
  changedNothing,
}: UseCaseRun): void => {
  if (
    command &&
    succeeded &&
    !changedNothing &&
    !published.includes(RESOURCE_CHANGED) &&
    !changesNoScreen.includes(name)
  )
    silentOf().push(name);
};

afterEach(() => {
  expect(
    silentOf().splice(0),
    "commands that succeeded without publishing resource.changed",
  ).toEqual([]);
});
