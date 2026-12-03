import { inject, Injectable } from "@angular/core";
import { PageRequest } from "@app/models/utils/pageRequest.entity";
import {
  BookRentalEntity,
  BookRentEntity,
} from "@app/pages/rentals/bookRental.entity";
import { pageQuery } from "@app/shared/utils/pageRequest.utility";
import { ApiService } from "@elvis8899/kit-angular";

@Injectable({
  providedIn: "root",
})
export class RentalService {
  private readonly _api = inject(ApiService);

  getPaginatedBookRentals(req?: PageRequest<BookRentalEntity, object>) {
    return this._api.get("bookRentals", { query: pageQuery(req) });
  }

  returnBook(id: string) {
    return this._api.put("bookRentals/return/:id", { params: { id } });
  }

  rentBook(rentBook: BookRentEntity) {
    return this._api.post("bookRentals/rent", { body: rentBook });
  }
}
