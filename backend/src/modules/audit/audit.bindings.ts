import { bind, bindRoutes } from "@elvis8899/kit-server";
import { auditRoutes, UserRole } from "@library/contracts";
import { AuditEntriesQuery } from "@modules/audit/queries/auditEntries.query";
import "@modules/auth/checks/bindingOptions";

/** The audit screen's routes. */
export const auditBindings = bindRoutes("Auditoria", auditRoutes, {
  auditEntries: {
    summary: "Listar quem alterou o quê, do mais recente",
    description:
      "Uma entrada por operação de escrita que deu certo, com quem fez, o registro que nomeou e o que recebeu. Só o administrador.",
    roles: [UserRole.Admin],
    responses: {
      422: "Filtro inválido, ou início que não é antes do fim.",
    },
    run: bind(
      AuditEntriesQuery,
      ({
        query: { page, limit, userId, useCase, recordId, from, before },
      }) => ({
        page: { page, limit },
        filters: { userId, useCase, recordId, from, before },
      }),
    ),
  },
});
