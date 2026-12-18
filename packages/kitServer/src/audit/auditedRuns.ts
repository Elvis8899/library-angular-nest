import { E, FPF, TE } from "../application/monads.js";
import type { RunHook } from "../application/runHooks.js";
import { auditEntryOf } from "./auditEntry.js";
import type { AuditLog } from "./auditLog.js";
import { currentAuditNote, currentRequesterId } from "./requester.js";

/**
 * Audits each command that succeeded: who asked, read once it succeeded (a
 * login names its account as it goes, `identifyRequester`), its name, what
 * its input names and what it logs of it, with what its run noted
 * (`noteForAudit`); but the `unaudited` ones, whose names the app lists (a
 * person's own reading). An entry that fails to be written is logged under
 * the command's name, and the command still answers.
 */
export const auditedRuns =
  <Named extends object>(
    auditLog: AuditLog<Named>,
    { unaudited = [] }: { unaudited?: readonly string[] } = {},
  ): RunHook =>
  ({ name, command, logged, logger }) =>
    command && !unaudited.includes(name)
      ? async ({ result }) => {
          if (E.isLeft(result)) return;
          const entry = auditEntryOf({
            useCase: name,
            input: logged,
            result: result.right,
            userId: currentRequesterId(),
            note: currentAuditNote(),
            names: auditLog.names,
          });
          await FPF.pipe(
            auditLog.record(entry),
            TE.orElseW((error) => {
              logger.error({ err: error }, `${name} not audited`);
              return TE.right(undefined);
            }),
          )();
        }
      : undefined;
