import { RouterModule } from "@angular/router";
import { AppComponent } from "@app/app.component";
import { Logger, LogLevel } from "@elvis8899/kit-angular";
import {
  createComponentFactory,
  Spectator,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService } from "@ngx-translate/core";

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
