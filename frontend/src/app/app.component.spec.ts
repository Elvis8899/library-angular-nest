import { RouterModule } from "@angular/router";
import { AppComponent } from "@app/app.component";
import { Logger, LogLevel } from "@elvis8899/kit-angular";
import { provideTranslateService } from "@ngx-translate/core";
import { createComponentFactory, Spectator } from "@openng/spectator/vitest";

Logger.level = LogLevel.Off;

describe("AppComponent", () => {
  let spectator: Spectator<AppComponent>;
  const createComponent = createComponentFactory({
    providers: [provideTranslateService()],
    component: AppComponent,
    imports: [RouterModule.forRoot([])],
  });

  beforeEach(() => (spectator = createComponent()));

  it("Should create app", () => {
    // Assert
    expect(spectator.query("router-outlet")).toBeTruthy();
  });
});
