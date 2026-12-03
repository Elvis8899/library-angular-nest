import { E, FPF, RunHook, TE } from "@elvis8899/kit-server";
import { auditEntryOf } from "@shared/audit/auditEntry";
import { AuditLog } from "@shared/audit/auditLog";
import { currentRequesterId } from "@shared/audit/requester";

/**
 * Audits each command that succeeded: who asked (read as it starts), its
 * name, the record its input or answer names and what it logs of the
 * input. An entry that fails to be written is logged under the command's
 * name, and the command still answers.
 */
export const auditedRuns =
  (auditLog: AuditLog): RunHook =>
  ({ name, command, logged, logger }) => {
    if (!command) return undefined;
    const requesterId = currentRequesterId();
    return async ({ result }) => {
      if (E.isLeft(result)) return;
      const entry = auditEntryOf(name, logged, result.right, requesterId);
      await FPF.pipe(
        auditLog.record(entry),
        TE.orElseW((error) => {
          logger.error({ err: error }, `${entry.useCase} not audited`);
          return TE.right(undefined);
        }),
      )();
    };
  };
