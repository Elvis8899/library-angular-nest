import { signal } from "@angular/core";
import { FormControl } from "@angular/forms";
import {
  createHostFactory,
  SpectatorHost,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService } from "@ngx-translate/core";
import { SearchFieldComponent } from "./searchField.component";

describe("SearchFieldComponent", () => {
  let spectator: SpectatorHost<SearchFieldComponent>;
  const createHost = createHostFactory({
    component: SearchFieldComponent,
    providers: [provideTranslateService()],
  });
  const input = () => spectator.query("input[name='search']");

  it("Should be an outlined search field with its label and example", () => {
    // Act
    spectator = createHost(
      `<app-search-field label="books.filters.search" placeholder="books.filters.searchExample" />`,
    );
    // Assert
    expect(spectator.query("mat-label")).toHaveText("books.filters.search");
    expect(spectator.query("mat-icon")).toHaveText("search");
    expect(input()).toHaveAttribute("type", "search");
    expect(input()).toHaveAttribute("autocomplete", "off");
    expect(input()?.placeholder).toBe("books.filters.searchExample");
    expect(input()).toHaveValue("");
  });

  it("Should have no placeholder without an example", () => {
    // Act
    spectator = createHost(`<app-search-field label="books.search" />`);
    // Assert
    expect(input()?.placeholder).toBe("");
  });

  it("Should show the screen's text and send what's typed", () => {
    // Arrange
    const search = signal("serra");
    spectator = createHost(
      `<app-search-field label="books.search" [text]="search()" (textChange)="search.set($event)" />`,
      { hostProps: { search } },
    );
    expect(input()).toHaveValue("serra");
    // Act
    spectator.typeInElement("prensa", "input[name='search']");
    // Assert
    expect(search()).toBe("prensa");
    // Act: the screen empties it
    search.set("");
    spectator.detectChanges();
    // Assert
    expect(input()).toHaveValue("");
  });

  it("Should type into a form's control, under the name given", () => {
    // Arrange
    const control = new FormControl("ana", { nonNullable: true });
    spectator = createHost(
      `<app-search-field [control]="control" label="books.search" name="people" />`,
      { hostProps: { control } },
    );
    expect(spectator.query("input[name='people']")).toHaveValue("ana");
    // Act
    spectator.typeInElement("bruno", "input[name='people']");
    // Assert
    expect(control.value).toBe("bruno");
  });
});
