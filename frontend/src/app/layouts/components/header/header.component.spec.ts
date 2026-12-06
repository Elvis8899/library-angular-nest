import { MatDialog } from "@angular/material/dialog";
import { RouterModule } from "@angular/router";
import { HeaderComponent } from "@app/layouts/components/header/header.component";
import { ChangePasswordDialogComponent } from "@app/pages/auth/changePassword/changePassword.dialog.component";
import { CredentialsService } from "@app/services/credentials.service";
import { usePtBR } from "@app/shared/utils/test/translations";
import { Logger, LogLevel } from "@elvis8899/kit-angular";
import {
  createComponentFactory,
  Spectator,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService, TranslateService } from "@ngx-translate/core";

Logger.level = LogLevel.Off;

// The language selector loads the default language, pt-BR, unless another
// spec left a language in localStorage (cleared before each test)
describe("HeaderComponent", () => {
  let spectator: Spectator<HeaderComponent>;
  let name: string | undefined;
  let admin: boolean;
  const credentialsServiceMock = {
    get credentials() {
      return name === undefined ? null : { user: { name } };
    },
    isAdmin: () => admin,
  };
  const open = vi.fn();
  const createComponent = createComponentFactory({
    component: HeaderComponent,
    imports: [RouterModule.forRoot([])],
    providers: [
      provideTranslateService(),
      { provide: CredentialsService, useValue: credentialsServiceMock },
      { provide: MatDialog, useValue: { open } },
    ],
    detectChanges: false,
  });

  function create(userName: string | undefined, isAdmin: boolean) {
    localStorage.removeItem("language");
    name = userName;
    admin = isAdmin;
    spectator = createComponent();
    usePtBR(spectator.inject(TranslateService));
    spectator.detectChanges();
  }

  it("Should show the user's name, initials and role", () => {
    // Act
    create("Ana Maria Souza", false);
    // Assert
    expect(spectator.query(".user-name")).toHaveText("Ana Maria Souza");
    expect(spectator.query(".avatar")).toHaveText("AS");
    expect(spectator.query(".user-role")).toHaveText("Cliente");
  });

  it("Should show an admin with a one-word name", () => {
    // Act
    create("admin", true);
    // Assert
    expect(spectator.query(".avatar")).toHaveText("A");
    expect(spectator.query(".user-role")).toHaveText("Administrador");
  });

  it("Should show nothing without credentials", () => {
    // Act
    create(undefined, false);
    // Assert
    expect(spectator.query(".user-name")).toHaveText("");
    expect(spectator.query(".avatar")).toHaveText("");
  });

  it("Should ask to open and close the menu", () => {
    // Arrange
    create("Ana", false);
    const toggled = vi.fn();
    spectator.output("menuToggle").subscribe(toggled);
    const button = () => spectator.query("button[name='toggleMenu']");
    // Assert
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(button()).toHaveAttribute("aria-label", "Abrir menu");
    // Act
    spectator.click("button[name='toggleMenu']");
    // Assert
    expect(toggled).toHaveBeenCalledTimes(1);
    // Act: the layout opens it
    spectator.setInput("menuOpen", true);
    // Assert
    expect(button()).toHaveAttribute("aria-expanded", "true");
    expect(button()).toHaveAttribute("aria-label", "Fechar menu");
    expect(button()?.querySelector("mat-icon")).toHaveText("close");
  });

  it("Should show the theme toggle and the language selector", () => {
    // Act
    create("Ana", false);
    // Assert
    expect(spectator.query("app-theme-toggle")).toBeTruthy();
    expect(spectator.query("app-language-selector")).toBeTruthy();
  });

  it("Should open the change of the user's password", () => {
    // Arrange
    create("Ana", false);
    // Act
    spectator.click("button[name='changePassword']");
    // Assert
    expect(open).toHaveBeenCalledExactlyOnceWith(
      ChangePasswordDialogComponent,
      { width: "400px" },
    );
    expect(spectator.query("button[name='changePassword']")).toHaveAttribute(
      "aria-label",
      "Trocar senha",
    );
  });
});
