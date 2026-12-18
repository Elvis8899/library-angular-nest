import { FormControl, ReactiveFormsModule } from "@angular/forms";
import {
  createDirectiveFactory,
  SpectatorDirective,
} from "@elvis8899/kit-angular-testing";
import { SelectOnFocusDirective } from "./selectOnFocus.directive";

describe("SelectOnFocusDirective", () => {
  let spectator: SpectatorDirective<SelectOnFocusDirective>;
  let control: FormControl<number | null>;
  const select = vi.fn();
  const createDirective = createDirectiveFactory({
    directive: SelectOnFocusDirective,
    imports: [ReactiveFormsModule],
  });

  const input = () => spectator.get("input");
  const fire = (type: string) => {
    spectator.dispatchFakeEvent(input(), type);
  };
  /** A press gives the focus between its start and its click. */
  const tap = () => {
    fire("pointerdown");
    input().focus();
    fire("click");
  };

  beforeEach(() => {
    control = new FormControl(0);
    spectator = createDirective(
      `<input appSelectOnFocus [formControl]="control" type="number" />`,
      { hostProps: { control } },
    );
    input().select = select;
  });

  it("Should select what's in the field when it takes the focus, changing nothing in its form", () => {
    // Act
    input().focus();
    // Assert
    expect(select).toHaveBeenCalledTimes(1);
    expect(control.value).toBe(0);
    expect(control.dirty).toBe(false);
  });

  it("Should select again once the tap that gave it the focus ends, and leave the next taps alone", () => {
    // Act
    tap();
    // Assert
    expect(select).toHaveBeenCalledTimes(2);
    // Act: places the cursor
    tap();
    // Assert
    expect(select).toHaveBeenCalledTimes(2);
  });

  it("Should leave the cursor a click places in a field focused with the keyboard", () => {
    // Arrange
    input().focus();
    // Act
    tap();
    // Assert
    expect(select).toHaveBeenCalledTimes(1);
  });

  it("Should go on from where the typing was when the window comes back", () => {
    // Arrange
    input().focus();
    // Act: the window's blur leaves the field the active element
    fire("blur");
    fire("focus");
    // Assert
    expect(select).toHaveBeenCalledTimes(1);
    // Act: the field left and taken again
    input().blur();
    input().focus();
    // Assert
    expect(select).toHaveBeenCalledTimes(2);
  });
});
