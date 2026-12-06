import { inject, Injectable } from "@angular/core";
import { Router } from "@angular/router";
import { AuthenticationService } from "@app/services/authentication.service";
import { CredentialsService } from "@app/services/credentials.service";
import { t } from "@app/shared/i18n/translations/translationKey";
import { SessionRecovery } from "@elvis8899/kit-angular";
import type { ErrorCode } from "@library/contracts";
import { TranslateService } from "@ngx-translate/core";

/**
 * This app's answers to the kit's error interceptor (`SessionRecovery`):
 * a refresh when the login has a refresh token; the login page when the
 * session ends; and, after the API's `auth.accessChanged` (a new role),
 * home when the new access no longer opens what was asked, still logged in.
 * No login again over the page and no renewals: the session ends instead.
 */
@Injectable({ providedIn: "root" })
export class AppSession extends SessionRecovery {
  private readonly _credentials = inject(CredentialsService);
  private readonly _authentication = inject(AuthenticationService);
  private readonly _router = inject(Router);
  private readonly _translate = inject(TranslateService);

  override readonly accessChangedCode: ErrorCode = "auth.accessChanged";

  refresh() {
    return this._credentials.credentials?.refreshToken
      ? this._authentication.refresh()
      : null;
  }

  end() {
    this._credentials.setCredentials();
    void this._router.navigate(["/login"]);
  }

  override lostAccess() {
    void this._router.navigate(["/"]);
    return new Error(this._translate.instant(t("auth.accessLost")));
  }
}
