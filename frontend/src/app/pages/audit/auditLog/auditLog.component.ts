import { DatePipe } from "@angular/common";
import { Component, computed, inject } from "@angular/core";
import { FormBuilder, ReactiveFormsModule } from "@angular/forms";
import { MatButton } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInput } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import { MatTableModule } from "@angular/material/table";
import {
  AuditEntryEntity,
  auditParams,
  AuditQuery,
  inputText,
  noAuditFilters,
} from "@app/pages/audit/audit.entity";
import { RESOURCE } from "@app/services/liveUpdates.service";
import { CustomizedTableComponent } from "@app/shared/components/customizedTable/customizedTable.component";
import { PaginatedDataSource } from "@app/shared/components/customizedTable/paginatedDataSource";
import { PageHeaderComponent } from "@app/shared/components/pageHeader/pageHeader.component";
import { injectCurrentLocale } from "@app/shared/i18n/currentLocale";
import { pageQuery } from "@app/shared/utils/pageRequest.utility";
import { injectScreenData } from "@app/shared/utils/screenData.utility";
import {
  ApiService,
  CellDefDirective,
  injectIsSmallScreen,
  Logger,
} from "@elvis8899/kit-angular";
import { TranslatePipe } from "@ngx-translate/core";
import { map } from "rxjs";

const log = new Logger("AuditLogComponent");

// The whole list of accounts, for the person filter
const ALL_USERS = 1000;

/**
 * Auditoria (Admin): who changed what, newest first, one row per write that
 * succeeded, searched by person, operation, record and days. A
 * row opens what the operation received.
 */
@Component({
  selector: "app-audit-log",
  templateUrl: "./auditLog.component.html",
  styleUrl: "./auditLog.component.scss",
  imports: [
    DatePipe,
    MatButton,
    MatFormFieldModule,
    MatInput,
    MatSelectModule,
    MatTableModule,
    CellDefDirective,
    CustomizedTableComponent,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
})
export class AuditLogComponent {
  private readonly _api = inject(ApiService);
  private readonly _fb = inject(FormBuilder);

  readonly locale = injectCurrentLocale();
  readonly isSmallScreen = injectIsSmallScreen();
  // Small screens leave out the record
  readonly columns = computed(() =>
    this.isSmallScreen()
      ? ["recordedAt", "user", "useCase", "input"]
      : ["recordedAt", "user", "useCase", "recordId", "input"],
  );
  readonly inputText = inputText;

  // The filter's users, none while they load or when they fail (the
  // filter then takes none), again as they change
  private readonly _users = injectScreenData(log, {
    watch: [RESOURCE.USERS],
    quiet: true,
    load: () =>
      this._api
        .get("users", { query: { limit: ALL_USERS } })
        .pipe(map(({ data }) => data)),
  });
  readonly users = computed(() => this._users() ?? []);

  readonly filters = this._fb.nonNullable.group<AuditQuery>({
    ...noAuditFilters,
  });

  readonly data = new PaginatedDataSource<AuditEntryEntity, AuditQuery>(
    // A page of the entries, newest first, with the filters filled in
    (request) =>
      this._api.get("audit", {
        query: {
          ...pageQuery(request),
          ...(request.query && auditParams(request.query)),
        },
      }),
    {
      log,
      query: noAuditFilters,
      sort: { property: "recordedAt", order: "desc" },
      displayedColumns: this.columns(),
      pageSize: 25,
    },
  );

  /** Whether the period ends before it starts. */
  periodInverted(): boolean {
    const { from, to } = this.filters.getRawValue();
    return !!from && !!to && from > to;
  }

  search() {
    if (this.periodInverted()) return;
    this.data.queryBy(this.filters.getRawValue());
  }

  clear() {
    this.filters.reset();
    this.data.queryBy(noAuditFilters);
  }
}
