import { MatTooltip } from "@angular/material/tooltip";
import {
  createHostFactory,
  SpectatorHost,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService } from "@ngx-translate/core";
import { InfoHintComponent } from "./infoHint.component";

describe("InfoHintComponent", () => {
  let spectator: SpectatorHost<InfoHintComponent>;
  const createHost = createHostFactory({
    component: InfoHintComponent,
    providers: [provideTranslateService()],
  });

  it("Should be a labelled ⓘ button whose hint is the text", () => {
    // Act
    spectator = createHost(`<app-info-hint text="books.queue.help" />`);
    // Assert
    const button = spectator.query("button[name='infoHint']");
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveAttribute("aria-label", "common.moreInfo");
    expect(spectator.query("mat-icon", { within: button })).toHaveText(
      "info_outline",
    );
    expect(spectator.query(MatTooltip)?.message).toBe("books.queue.help");
  });

  it("Should open only its hint, not what it sits in", () => {
    // Arrange
    const outer = vi.fn();
    spectator = createHost(
      `<div (click)="outer()"><app-info-hint text="books.queue.help" /></div>`,
      { hostProps: { outer } },
    );
    // Act
    spectator.click("button[name='infoHint']");
    // Assert
    expect(outer).not.toHaveBeenCalled();
  });
});
