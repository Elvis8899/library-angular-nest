import { inject, Injectable } from "@angular/core";
import { PageRequest } from "@app/models/utils/pageRequest.entity";
import {
  AuditEntryEntity,
  auditParams,
  AuditQuery,
} from "@app/pages/audit/audit.entity";
import { pageQuery } from "@app/shared/utils/pageRequest.utility";
import { ApiService } from "@elvis8899/kit-angular";

@Injectable({ providedIn: "root" })
export class AuditService {
  private readonly _api = inject(ApiService);

  /** A page of the entries, newest first, with the filters filled in. */
  getEntries(req: PageRequest<AuditEntryEntity, AuditQuery>) {
    return this._api.get("audit", {
      query: { ...pageQuery(req), ...(req.query && auditParams(req.query)) },
    });
  }
}
