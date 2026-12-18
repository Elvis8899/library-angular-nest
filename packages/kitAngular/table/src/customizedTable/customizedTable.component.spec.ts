import { MatTableModule } from "@angular/material/table";
import type { PageRequest } from "@elvis8899/kit-angular";
import { Logger, PaginatedDataSource } from "@elvis8899/kit-angular";
import {
  createHostFactory,
  SpectatorHost,
} from "@elvis8899/kit-angular-testing";
import type { Page } from "@elvis8899/kit-routes";
import { provideTranslateService } from "@ngx-translate/core";
import { Observable, of } from "rxjs";
import { CustomizedTableComponent } from "./customizedTable.component";

const log = new Logger("CustomizedTableComponent");
interface T {
  id: number;
  name: string;
}
interface Q {
  name: string;
}

const testData: T[] = [
  { id: 1, name: "Item 1" },
  { id: 2, name: "Item 2" },
  { id: 3, name: "Item 3" },
];

const MockService = {
  getPaginated: vi.fn((req?: PageRequest<T, Q>): Observable<Page<T>> => {
    const page = req?.page ?? 0;
    const limit = req?.limit ?? 1;
    return of({
      data: testData.slice(page * limit, (page + 1) * limit),
      page,
      limit,
      count: testData.length,
    });
  }),
};

describe("CustomizedTableComponent", () => {
  let spectator: SpectatorHost<CustomizedTableComponent<T, Q>>;
  const createHost = createHostFactory({
    providers: [provideTranslateService()],
    component: CustomizedTableComponent,
    imports: [MatTableModule],
    detectChanges: false,
  });

  beforeEach(() => {
    spectator = createHost(
      `<app-customized-table [data]="data" class="table">
          <ng-container matColumnDef="name">
            <th mat-header-cell *matHeaderCellDef>Name</th>
            <td mat-cell *matCellDef="let item">{{ item.name }}</td>
          </ng-container>  
        </app-customized-table>`,
      {
        hostProps: {
          data: new PaginatedDataSource<T, Q>(
            (req) => MockService.getPaginated(req),
            {
              log: log,
              query: { name: "" },
              sort: {
                property: "name",
                order: "asc",
              },
              displayedColumns: ["name"],
              pageSize: 1,
            },
          ),
        },
      },
    ) as SpectatorHost<CustomizedTableComponent<T, Q>>;

    spectator.detectChanges();
  });

  it("Should create", () => {
    expect(MockService.getPaginated).toHaveBeenCalledTimes(1);
    expect(spectator.query(".table-wrapper")).toExist();
    expect(spectator.queryAll("tr").length).toBe(2);
    expect(spectator.queryLast("tr")).toHaveText("Item 1");
  });

  it("Should change page", () => {
    //
    expect(spectator.queryAll("tr").length).toBe(2);
    spectator.click(".mat-mdc-paginator-navigation-next");
    expect(spectator.queryAll("tr").length).toBe(2);
    expect(spectator.queryLast("tr")).toHaveText("Item 2");
  });

  it("Should show the progress bar only while loading", () => {
    expect(spectator.query("mat-progress-bar")).toHaveClass("hidden");
    expect(spectator.query("mat-progress-bar")).toHaveAttribute(
      "aria-label",
      "common.loading",
    );
    spectator.component.data()["loading"].next(true);
    spectator.detectChanges();
    expect(spectator.query("mat-progress-bar")).not.toHaveClass("hidden");
  });

  it("Should show the empty state when there are no rows", () => {
    // Act
    spectator.component.data().data$.next([]);
    spectator.detectChanges();
    // Assert
    expect(spectator.query(".no-data")).toHaveText("common.noResults");
    // Not while loading, when the rows may still come
    spectator.component.data()["loading"].next(true);
    spectator.detectChanges();
    expect(spectator.query(".no-data")).toHaveText("");
  });

  it("Change paginationSize should show all items", () => {
    spectator.click(".mat-mdc-paginator-touch-target");
    spectator.click(spectator.queryLast(".mdc-list-item"));
    expect(spectator.queryAll("tr").length).toBe(4);
  });

  it("Should hide the paginator without a page", () => {
    spectator.component.data().page$.next(null as unknown as Page<T>);
    spectator.detectChanges();
    expect(spectator.query(".mat-mdc-paginator-navigation-next")).not.toExist();
  });
});

describe("CustomizedTableComponent's empty text", () => {
  const createHost = createHostFactory({
    providers: [provideTranslateService()],
    component: CustomizedTableComponent,
    imports: [MatTableModule],
  });

  it("Should say the page's own empty text when it gives one", () => {
    // Arrange
    const spectator = createHost(
      `<app-customized-table [data]="data" empty="books.list.empty">
          <ng-container matColumnDef="name">
            <th mat-header-cell *matHeaderCellDef>Name</th>
            <td mat-cell *matCellDef="let item">{{ item.name }}</td>
          </ng-container>
        </app-customized-table>`,
      {
        hostProps: {
          data: new PaginatedDataSource<T, Q>(
            () => of({ data: [], page: 0, limit: 1, count: 0 }),
            {
              log: log,
              query: { name: "" },
              sort: { property: "name", order: "asc" },
              displayedColumns: ["name"],
              pageSize: 1,
            },
          ),
        },
      },
    );
    // Act
    spectator.detectChanges();
    // Assert
    expect(spectator.query(".no-data")).toHaveText("books.list.empty");
  });
});
