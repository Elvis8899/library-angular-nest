import { Component, computed, input } from "@angular/core";
import { ReactiveFormsModule } from "@angular/forms";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatSelectModule } from "@angular/material/select";
import type { TextKey } from "@elvis8899/kit-angular";
import { TranslatePipe } from "@ngx-translate/core";
import { SearchSelectComponent } from "./searchSelect.component";

/** Someone a field picks. */
export interface Person {
  id: string;
  name: string;
  // Left since: offered only while picked (old records keep their names)
  active?: boolean;
  // A word after the name, not searched
  note?: TextKey;
}

/**
 * Picks a person, or several (`multiple`), by typing part of the name: the
 * search select over people, by their ids. Pass the active people and those an old
 * record names, inactive ones included: only the ones picked of those are
 * offered, marked inactive.
 *
 *   <app-person-select [control]="form.controls.assigneeId" [people]="people()"
 *     label="tasks.assignee" name="assignee" />
 */
@Component({
  selector: "app-person-select",
  templateUrl: "./searchSelect.component.html",
  styleUrl: "./searchSelect.component.scss",
  imports: [
    MatFormFieldModule,
    MatSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
})
export class PersonSelectComponent extends SearchSelectComponent {
  readonly people = input.required<readonly Person[]>();

  protected override readonly choices = computed(() =>
    this.people().map(({ id, name, active, note }) => ({
      value: id,
      label: name,
      active,
      note,
    })),
  );
}
