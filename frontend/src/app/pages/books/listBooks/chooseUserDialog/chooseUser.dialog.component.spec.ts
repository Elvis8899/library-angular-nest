import { provideHttpClientTesting } from "@angular/common/http/testing";
import { ApplicationRef } from "@angular/core";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { ROLE } from "@app/models/credentials.entity";
import { UserEntity } from "@app/models/user.entity";
import { PaginatedResponse } from "@app/models/utils/paginatedResponse.entity";
import { ChooseUserDialogComponent } from "@app/pages/books/listBooks/chooseUserDialog/chooseUser.dialog.component";
import { RESOURCE } from "@app/services/liveUpdates.service";
import { liveUpdatesTesting } from "@app/shared/utils/test/liveUpdates";
import { Logger, LogLevel } from "@elvis8899/kit-angular";
import {
  apiError,
  apiTesting,
  createComponentFactory,
  Spectator,
} from "@elvis8899/kit-angular-testing";
import { NotificationService } from "@elvis8899/kit-angular/notifications";
import { provideTranslateService } from "@ngx-translate/core";
import { noop, Subject } from "rxjs";

Logger.level = LogLevel.Off;

describe("ChooseUserDialogComponent", () => {
  let spectator: Spectator<ChooseUserDialogComponent>;
  const user = (
    id: string,
    name: string,
    role: UserEntity["role"] = ROLE.CLIENT,
  ): UserEntity => ({
    id,
    name,
    email: `${name.toLowerCase().split(" ")[0]}@example.com`,
    cpf: "529.982.247-25",
    role,
    active: true,
    lastAccessAt: null,
    createdAt: new Date().toDateString(),
    updatedAt: new Date().toDateString(),
  });
  const users = [
    user("1", "Ana Souza"),
    user("2", "Bruno Lima"),
    user("3", "Admin", ROLE.ADMIN),
  ];
  const api = apiTesting();
  const live = liveUpdatesTesting();
  const dialogRefMock = { close: vi.fn(noop) };

  const createComponent = createComponentFactory({
    component: ChooseUserDialogComponent,
    providers: [
      provideTranslateService(),
      provideHttpClientTesting(),
      api.provider,
      live.provider,
      {
        provide: MAT_DIALOG_DATA,
        useValue: { book: { name: "Dom Casmurro" } },
      },
      { provide: MatDialogRef, useValue: dialogRefMock },
    ],
    mocks: [NotificationService],
  });

  beforeEach(() => {
    dialogRefMock.close.mockClear();
    api
      .reset()
      .answer("GET users", { data: users, count: 3, limit: 1000, page: 0 });
  });

  const optionTexts = () =>
    spectator
      .queryAll("mat-option", { root: true })
      .map((option) => option.textContent?.replace(/\s+/g, " ").trim());

  // The options live in an overlay, outside the fixture's view
  function render() {
    spectator.inject(ApplicationRef).tick();
  }

  function openOptions() {
    spectator.focus("input[name='client']");
    render();
  }

  function search(text: string) {
    spectator.typeInElement(text, "input[name='client']");
    render();
  }

  it("Should load every client at once, without admins, again as they change", () => {
    // Act
    spectator = createComponent();
    // Assert
    expect(api.sent("GET users")).toEqual([{ query: { limit: 1000 } }]);
    expect(spectator.component.clients().map((u) => u.id)).toEqual(["1", "2"]);
    expect(spectator.query(".intro")).toContainText(
      "rentals.rent.chooseClient",
    );
    expect(spectator.query("mat-progress-bar")).toHaveClass("hidden");
    // Act
    api.answer("GET users", {
      data: [...users, user("4", "Carla Dias")],
      count: 4,
      limit: 1000,
      page: 0,
    });
    live.change(RESOURCE.USERS);
    // Assert
    expect(spectator.component.clients().map((u) => u.id)).toEqual([
      "1",
      "2",
      "4",
    ]);
  });

  it("Should show the progress bar while loading", () => {
    // Arrange
    api.answer("GET users", () => new Subject<PaginatedResponse<UserEntity>>());
    // Act
    spectator = createComponent();
    openOptions();
    // Assert
    expect(spectator.query("mat-progress-bar")).not.toHaveClass("hidden");
    // No "not found" while the clients may still come
    expect(optionTexts()).toEqual([]);
  });

  it("If loading the users fails, should close", () => {
    // Arrange
    api.fail("GET users", apiError(500, { message: "Falhou" }));
    // Act
    spectator = createComponent();
    spectator.detectChanges();
    // Assert
    expect(dialogRefMock.close).toHaveBeenCalledTimes(1);
  });

  it("Should search the clients by name or email", () => {
    // Arrange
    spectator = createComponent();
    openOptions();
    // Assert
    expect(optionTexts()).toEqual([
      "Ana Souza ana@example.com",
      "Bruno Lima bruno@example.com",
    ]);
    // Act
    search("BRU");
    // Assert
    expect(optionTexts()).toEqual(["Bruno Lima bruno@example.com"]);
    // Act: accents and extra spaces don't matter
    search("  brúno  lima ");
    // Assert
    expect(optionTexts()).toEqual(["Bruno Lima bruno@example.com"]);
    // Act
    search("nobody");
    // Assert
    expect(optionTexts()).toEqual(["rentals.rent.noClients"]);
  });

  it("Should rent only after a client is picked, closing with their id", () => {
    // Arrange
    spectator = createComponent();
    openOptions();
    // Assert
    expect(spectator.query("button[name='confirmDialog']")).toBeDisabled();
    // Act
    spectator.click(spectator.queryAll("mat-option", { root: true })[1]);
    // Assert
    expect(spectator.query("input[name='client']")).toHaveValue("Bruno Lima");
    // Every client shows again when the panel reopens
    expect(spectator.component.filteredClients()).toHaveLength(2);
    // Act
    spectator.click("button[name='confirmDialog']");
    // Assert
    expect(dialogRefMock.close).toHaveBeenCalledExactlyOnceWith("2");
  });

  it("Should not rent when the search is left without picking a client", () => {
    // Arrange
    spectator = createComponent();
    openOptions();
    search("Bru");
    // Act: requireSelection clears the field when it's left
    spectator.blur("input[name='client']");
    spectator.component.clientControl.setValue(null);
    spectator.detectChanges();
    // Assert
    expect(spectator.query("button[name='confirmDialog']")).toBeDisabled();
  });

  it("Should close without a client on cancel", () => {
    // Arrange
    spectator = createComponent();
    // Act
    spectator.click("button[name='cancel']");
    // Assert
    expect(dialogRefMock.close).toHaveBeenCalledExactlyOnceWith(undefined);
  });
});
