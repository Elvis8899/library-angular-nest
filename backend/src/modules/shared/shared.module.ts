import { clockProviders, defineModule } from "@elvis8899/kit-server";
import { businessTimeZone } from "@library/contracts";
import { auditLogProviders } from "@shared/audit/auditLog.providers";
import { prismaProviders } from "@shared/prisma/prisma.providers";
import { storageProviders } from "@shared/storage/storage.providers";
import { useCaseRunProviders } from "@shared/useCaseRuns.providers";

/** The infrastructure every module takes: the use cases' runs (the logger,
 * the metrics, the ids, the events and the runs' hooks), the audit, the
 * clock (its days the business's, America/Sao_Paulo), the database and the files. It takes nothing of the app's
 * modules. */
export const sharedModule = defineModule({
  name: "shared",
  providers: [
    ...useCaseRunProviders,
    ...auditLogProviders,
    ...clockProviders(businessTimeZone),
    ...prismaProviders,
    ...storageProviders,
  ],
});
