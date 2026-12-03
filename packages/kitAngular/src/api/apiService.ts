import { HttpClient } from "@angular/common/http";
import { inject, Injectable, InjectionToken } from "@angular/core";
import type { ErrorCode, Method } from "@elvis8899/kit-routes";
import type { Observable } from "rxjs";
import { sentParams } from "../utils/queryParams";
import type {
  ApiCall,
  CallAnswer,
  CallArgs,
  CallOptions,
  ContentPathOf,
  PathOf,
} from "./apiRoutes";

/** Where the API's routes are, the paths' prefix: `/v1` unless provided
 * (`{ provide: API_URL, useValue: "https://api.example.com/v2" }`). */
export const API_URL = new InjectionToken<string>("API_URL", {
  providedIn: "root",
  factory: () => "/v1",
});

// What a call holds at run time, whichever its route
interface Sent {
  params?: Record<string, string>;
  query?: object;
  body?: unknown;
  upload?: Upload;
}

// An upload's file and its form fields, text on the wire
type Upload = { file: File } & Record<string, string | number | boolean>;

// A multipart form: the fields first, then the file, as the API reads them
const formOf = ({ file, ...fields }: Upload) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields))
    form.append(name, String(value));
  form.append("file", file, file.name);
  return form;
};

/**
 * The API's routes as the app's contracts declare them (`ApiRegister`): a
 * call names its route by method and path, and its parameters, query
 * string, body and answer are the route's, so a path, field or answer that
 * isn't doesn't compile. `api.put("books/:id", { params: { id }, body })`.
 */
@Injectable({
  providedIn: "root",
})
export class ApiService {
  private readonly _http = inject(HttpClient);
  private readonly _url = inject(API_URL).replace(/\/$/, "");

  get<P extends PathOf<"GET">>(
    path: P,
    ...[request, options]: CallArgs<"GET", P>
  ): CallAnswer<"GET", P> {
    return this._call("GET", path, request, options);
  }

  post<P extends PathOf<"POST">>(
    path: P,
    ...[request, options]: CallArgs<"POST", P>
  ): CallAnswer<"POST", P> {
    return this._call("POST", path, request, options);
  }

  put<P extends PathOf<"PUT">>(
    path: P,
    ...[request, options]: CallArgs<"PUT", P>
  ): CallAnswer<"PUT", P> {
    return this._call("PUT", path, request, options);
  }

  delete<P extends PathOf<"DELETE">>(
    path: P,
    ...[request, options]: CallArgs<"DELETE", P>
  ): CallAnswer<"DELETE", P> {
    return this._call("DELETE", path, request, options);
  }

  /** A file's bytes, from a route whose answer is one (`content`). */
  download<P extends ContentPathOf>(
    path: P,
    ...[request, options]: CallArgs<"GET", P>
  ): Observable<Blob> {
    const { url, params } = this._target(path, request);
    return this._http.get(url, { params, responseType: "blob", ...options });
  }

  private _call<T, Code extends ErrorCode>(
    method: Method,
    path: string,
    request?: object,
    options: CallOptions = {},
  ): ApiCall<T, Code> {
    const { body, upload }: Sent = request ?? {};
    const { url, params } = this._target(path, request);
    // The codes are only in its type
    return this._http.request<T>(method, url, {
      body: upload ? formOf(upload) : body,
      params,
      ...options,
    }) as ApiCall<T, Code>;
  }

  // The route's URL with its parameters, and its query string
  private _target(path: string, request: object = {}) {
    const { params = {}, query = {} }: Sent = request;
    const url = path.replace(/:(\w+)/g, (_, name: string) =>
      encodeURIComponent(params[name]),
    );
    return { url: `${this._url}/${url}`, params: sentParams(query) };
  }
}
