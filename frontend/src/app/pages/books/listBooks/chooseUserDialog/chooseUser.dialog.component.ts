import { Component, computed, effect, inject, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { MatAutocompleteModule } from "@angular/material/autocomplete";
import { MatDialogContent, MatDialogTitle } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIcon } from "@angular/material/icon";
import { MatInput } from "@angular/material/input";
import { MatProgressBar } from "@angular/material/progress-bar";
import { ROLE } from "@app/models/credentials.entity";
import { UserEntity } from "@app/models/user.entity";
import { BookEntity } from "@app/pages/books/book.entity";
import { RESOURCE } from "@app/services/liveUpdates.service";
import { DialogActionsComponent } from "@app/shared/components/dialogActions/dialogActions.component";
import { injectScreenData } from "@app/shared/utils/screenData.utility";
import { textKey } from "@app/shared/utils/textMatch.utility";
import { StronglyTypedDialog } from "@app/shared/utils/typedDialog.utility";
import { ApiService, Logger } from "@elvis8899/kit-angular";
import { TranslatePipe } from "@ngx-translate/core";
import { map } from "rxjs";

const log = new Logger("ChooseUserDialogComponent");

// The API's largest page. The users endpoint has no search or role filter,
// so the clients are loaded at once and searched here.
const allUsersPage = { limit: 1000 };

export interface ChooseUserDialogData {
  book: BookEntity;
}

/** Picks the client renting a book; closes with their id. */
@Component({
  selector: "app-choose-user-dialog",
  templateUrl: "./chooseUser.dialog.component.html",
  styleUrl: "./chooseUser.dialog.component.scss",
  imports: [
    ReactiveFormsModule,
    MatAutocompleteModule,
    DialogActionsComponent,
    MatDialogContent,
    MatDialogTitle,
    MatFormFieldModule,
    MatIcon,
    MatInput,
    MatProgressBar,
    TranslatePipe,
  ],
})
export class ChooseUserDialogComponent extends StronglyTypedDialog<
  ChooseUserDialogData,
  string
> {
  private readonly _api = inject(ApiService);

  readonly bookName = this.data.book.name;
  // The clients, loaded again as the users change; the dialog closes when
  // they can't be loaded, the failure's message shown
  private readonly _clients = injectScreenData(log, {
    watch: [RESOURCE.USERS],
    load: () =>
      this._api
        .get("users", { query: allUsersPage })
        .pipe(map(({ data }) => data.filter((u) => u.role !== ROLE.ADMIN))),
  });
  readonly loading = computed(() => this._clients() === undefined);
  readonly clients = computed((): UserEntity[] => this._clients() ?? []);

  // The picked user. With requireSelection the control doesn't take the
  // typed text: it stays as it was while typing, and becomes null when the
  // field is left without picking a user. The text goes to `search`.
  readonly clientControl = new FormControl<UserEntity | null>(null);
  readonly search = signal("");
  readonly selectedClient = toSignal(this.clientControl.valueChanges, {
    initialValue: this.clientControl.value,
  });

  constructor() {
    super();
    effect(() => {
      if (this._clients() === null) this.dialogRef.close();
    });
  }

  readonly filteredClients = computed(() => {
    // Accents, case and extra spaces don't matter
    const search = textKey(this.search());
    return this.clients().filter(
      (client) =>
        textKey(client.name).includes(search) ||
        textKey(client.email).includes(search),
    );
  });

  onSearch(event: Event) {
    this.search.set((event.target as HTMLInputElement).value);
  }

  // Shows every client again when the panel reopens on a picked one
  onClientPicked() {
    this.search.set("");
  }

  rent() {
    this.dialogRef.close(this.selectedClient()?.id);
  }

  displayName(user: UserEntity | null): string {
    return user?.name ?? "";
  }
}
