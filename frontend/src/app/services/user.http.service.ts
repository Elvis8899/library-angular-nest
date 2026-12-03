import { Injectable, inject } from "@angular/core";
import { UserEntity } from "@app/models/user.entity";
import { PageRequest } from "@app/models/utils/pageRequest.entity";
import { pageQuery } from "@app/shared/utils/pageRequest.utility";
import { ApiService } from "@elvis8899/kit-angular";
import type {
  LoginRequest,
  UserChangesRequest,
  UserRequest,
} from "@library/contracts";

@Injectable({
  providedIn: "root",
})
export class UserService {
  private readonly _api = inject(ApiService);

  login(credentials: LoginRequest) {
    return this._api.post("login", { body: credentials });
  }

  logout() {
    return this._api.post("logout");
  }

  refresh(refreshToken: string) {
    return this._api.post(
      "refresh",
      { body: { refreshToken } },
      { headers: { noauth: "true" } },
    );
  }

  getPaginatedUsers(req?: PageRequest<UserEntity, object>) {
    return this._api.get("users", { query: pageQuery(req) });
  }

  addUser(user: UserRequest) {
    return this._api.post("users", { body: user });
  }

  getUser(user: UserEntity) {
    return this._api.get("users/:id", { params: { id: user.id } });
  }

  editUser(id: string, changes: UserChangesRequest) {
    return this._api.put("users/:id", { params: { id }, body: changes });
  }

  deactivateUser(user: UserEntity) {
    return this._api.post("users/:id/deactivate", { params: { id: user.id } });
  }

  reactivateUser(user: UserEntity) {
    return this._api.post("users/:id/reactivate", { params: { id: user.id } });
  }

  deleteUser(user: UserEntity) {
    return this._api.delete("users/:id", { params: { id: user.id } });
  }
}
