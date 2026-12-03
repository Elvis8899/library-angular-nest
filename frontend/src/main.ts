import { bootstrapApplication } from "@angular/platform-browser";
import { AppComponent } from "@app/app.component";
import { appConfig } from "@app/app.config";
import { Logger } from "@elvis8899/kit-angular";
const log = new Logger("Main");
bootstrapApplication(AppComponent, appConfig).catch((err: unknown) => {
  log.error(err);
});
