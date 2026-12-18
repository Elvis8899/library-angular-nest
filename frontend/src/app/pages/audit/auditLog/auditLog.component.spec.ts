import { BreakpointObserver, BreakpointState } from "@angular/cdk/layout";
import { ApplicationRef } from "@angular/core";
import { ROLE } from "@app/models/credentials.entity";
import { UserEntity } from "@app/models/user.entity";
import {
  AuditEntryEntity,
  auditParams,
  AuditQuery,
  noAuditFilters,
} from "@app/pages/audit/audit.entity";
import { AuditLogComponent } from "@app/pages/audit/auditLog/auditLog.component";
import { RESOURCE } from "@app/services/liveUpdates.service";
import { liveUpdatesTesting } from "@app/shared/utils/test/liveUpdates";
import { Logger, LogLevel } from "@elvis8899/kit-angular";
import {
  apiTesting,
  createComponentFactory,
  Spectator,
} from "@elvis8899/kit-angular-testing";
import { NotificationService } from "@elvis8899/kit-angular/notifications";
import { provideTranslateService } from "@ngx-translate/core";
import { BehaviorSubject, of, throwError } from "rxjs";

const user = (id: string, name: string): UserEntity => ({
  id,
  name,
  email: `${id}@example.com`,
  cpf: "",
  role: ROLE.ADMIN,
  active: true,
  lastAccessAt: null,
  createdAt: "2026-10-01T12:00:00Z",
  updatedAt: "2026-10-01T12:00:00Z",
});

const entry = (
  overrides: Partial<AuditEntryEntity> = {},
): AuditEntryEntity => ({
  id: "e1",
  userId: "u1",
  userName: "Ana",
  useCase: "UpdateUser",
  recordId: "u2",
  input: { id: "u2" },
  recordedAt: "2026-10-21T12:00:00Z",
  ...overrides,
});

Logger.level = LogLevel.Off;

describe("AuditLogComponent", () => {
  let spectator: Spectator<AuditLogComponent>;
  let breakpoints: BehaviorSubject<BreakpointState>;
  const api = apiTesting();
  const listEntries = api.fn("GET audit");
  const listUsers = api.fn("GET users");
  const live = liveUpdatesTesting();

  const createComponent = createComponentFactory({
    component: AuditLogComponent,
    providers: [
      provideTranslateService(),
      api.provider,
      live.provider,
      {
        provide: BreakpointObserver,
        useFactory: () => ({ observe: () => breakpoints }),
      },
    ],
    mocks: [NotificationService],
  });

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, " ").trim();
  const rows = () => spectator.queryAll("tr.mat-mdc-row");
  const lastQuery = () => listEntries.mock.lastCall?.[0].query;
  // The query string of the first page with the filters
  const entriesQuery = (filters: AuditQuery) => ({
    limit: 25,
    ...auditParams(filters),
  });

  beforeEach(() => {
    breakpoints = new BehaviorSubject<BreakpointState>({
      matches: false,
      breakpoints: {},
    });
    listEntries.mockReset().mockReturnValue(
      of({
        data: [
          entry(),
          entry({
            id: "e2",
            userId: null,
            userName: null,
            useCase: "LoginCommand",
            recordId: null,
            input: null,
          }),
        ],
        count: 2,
        page: 0,
        limit: 25,
      }),
    );
    listUsers.mockReset().mockReturnValue(
      of({
        data: [user("u1", "Ana")],
        count: 1,
        page: 0,
        limit: 1000,
      }),
    );
    spectator = createComponent();
  });

  it("Should list the entries, newest first, with who and what", () => {
    expect(listEntries).toHaveBeenCalledWith({
      query: entriesQuery(noAuditFilters),
    });
    expect(listUsers).toHaveBeenCalledWith({ query: { limit: 1000 } });
    expect(rows()).toHaveLength(2);
    const [first, second] = rows();
    expect(text(first)).toContain("Ana");
    expect(text(first)).toContain("UpdateUser");
    expect(text(first)).toContain("u2");
    expect(first.querySelector("pre")).toContainText('"id": "u2"');
    expect(text(second)).toContain("audit.noAccount");
    expect(second.querySelector("details")).toBeNull();
    expect(spectator.component.users()).toEqual([user("u1", "Ana")]);
  });

  it("Should offer the accounts again as they change", () => {
    listUsers.mockReturnValue(
      of({
        data: [user("u1", "Ana"), user("u2", "Bia")],
        count: 2,
        page: 0,
        limit: 1000,
      }),
    );

    live.change(RESOURCE.USERS);

    expect(spectator.component.users().map(({ name }) => name)).toEqual([
      "Ana",
      "Bia",
    ]);
  });

  it("Should filter by what was filled in, and clear the filters", () => {
    spectator.component.filters.patchValue({ userId: "u1", useCase: "User" });
    spectator.click("button[name='search']");

    expect(lastQuery()).toEqual(
      entriesQuery({ ...noAuditFilters, userId: "u1", useCase: "User" }),
    );

    spectator.click("button[name='clear']");
    expect(lastQuery()).toEqual(entriesQuery(noAuditFilters));
    expect(spectator.component.filters.getRawValue()).toEqual(noAuditFilters);
  });

  it("Should not search a period ending before it starts", () => {
    spectator.component.filters.patchValue({
      from: "2026-10-22",
      to: "2026-10-21",
    });
    spectator.detectChanges();
    spectator.click("button[name='search']");

    expect(spectator.query("p.error")).toHaveText("audit.periodInverted");
    expect(listEntries).toHaveBeenCalledTimes(1);
  });

  it("Should offer every account to filter by", () => {
    spectator.click("mat-select[name='userId']");
    spectator.inject(ApplicationRef).tick();
    expect(
      spectator
        .queryAll("mat-option", { root: true })
        .map((option) => text(option)),
    ).toEqual(["audit.anyone", "Ana"]);
  });

  it("Should show fewer columns on a small screen, and no accounts when they fail", () => {
    breakpoints.next({ matches: true, breakpoints: {} });
    listUsers.mockReturnValue(throwError(() => new Error("x")));
    spectator = createComponent();

    expect(spectator.component.columns()).toEqual([
      "recordedAt",
      "user",
      "useCase",
      "input",
    ]);
    expect(spectator.component.users()).toEqual([]);
  });
});
