import { PageQuery, route } from "@elvis8899/kit-routes";
import { BookRentalPage, RentBookRequest } from "./schemas.js";

/** The rental module's routes (Lending example). */
export const rentalRoutes = {
  bookRentals: route.get("bookRentals", {
    query: PageQuery,
    answers: BookRentalPage,
  }),
  rentBook: route.post("bookRentals/rent", {
    body: RentBookRequest,
    status: 201,
    errors: [
      "user.notFound",
      ["rental.unavailable", "o exemplar não está disponível"],
    ],
  }),
  returnBook: route.put("bookRentals/return/:id", {
    errors: [
      ["rental.notFound", "inexistente, ou de outro cliente"],
      ["rental.finished", "já devolvido"],
    ],
  }),
};
