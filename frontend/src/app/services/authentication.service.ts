import { inject, Injectable } from "@angular/core";
import { Credentials } from "@app/models/credentials.entity";
import { CredentialsService } from "@app/services/credentials.service";
import { ApiService } from "@elvis8899/kit-angular";
import type { ChangePasswordRequest } from "@library/contracts";
import { catchError, map, Observable, of, switchMap } from "rxjs";

export interface LoginContext {
  email: string;
  password: string;
}

/**
 * Logs the user in and out: the API's requests, and this browser's login
 * (`CredentialsService`) after each.
 */
@Injectable({
  providedIn: "root",
})
export class AuthenticationService {
  private readonly _api = inject(ApiService);
  private readonly _credentialsService = inject(CredentialsService);

  /**
   * Authenticates the user.
   * @param context The login parameters.
   * @return The user credentials.
   */
  login(context: LoginContext): Observable<Credentials> {
    return this._api
      .post("login", { body: context })
      .pipe(
        switchMap((credentials) => this._credentialsService.enter(credentials)),
      );
  }

  /**
   * Changes the user's own password. The API ends the account's other
   * sessions and answers this one new tokens, which are stored: the old
   * refresh token no longer refreshes. Its socket stays open; the caller
   * connects it again with the new tokens (`LiveUpdatesService.reconnect`).
   * @return The new user credentials.
   */
  changePassword(change: ChangePasswordRequest): Observable<Credentials> {
    return this._api
      .put("users/me/password", { body: change })
      .pipe(
        switchMap((credentials) => this._credentialsService.enter(credentials)),
      );
  }

  /**
   * Logs out the user: revokes its refresh tokens on the server and clears
   * the stored credentials. The local session ends even if the server call
   * fails.
   * @return False when another account logged in meanwhile, in another tab:
   * the app is loading anew with its login.
   */
  logout(): Observable<boolean> {
    const revoke$ = this._credentialsService.isAuthenticated()
      ? this._api.post("logout").pipe(catchError(() => of(undefined)))
      : of(undefined);
    return revoke$.pipe(map(() => this._credentialsService.end()));
  }
}
