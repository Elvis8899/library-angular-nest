import { bind, bindRoutes } from "@elvis8899/kit-server";
import { rentalRoutes, UserRole } from "@library/contracts";
import "@modules/auth/checks/bindingOptions";
import { RentBookCommand } from "@modules/rental/commands/rentBook.command";
import { ReturnBookCommand } from "@modules/rental/commands/returnBook.command";
import { RentalStatusEnum } from "@modules/rental/domain/bookRental.entity";
import { PaginatedBookRentalsQuery } from "@modules/rental/queries/paginatedBookRentals.query";
import { RequestJWTPayload } from "@shared/utils/http/authenticatedRequest";

// A client's own: an admin sees and acts on every one's
const ownerOf = ({ role, sub }: RequestJWTPayload): string | undefined =>
  role === UserRole.Admin ? undefined : sub;

/** The rental module's routes (Lending example). */
export const rentalBindings = bindRoutes("Empréstimos", rentalRoutes, {
  bookRentals: {
    summary: "Listar Empréstimos de livros",
    description: "Os em andamento; os de um cliente, só os dele.",
    run: bind(
      PaginatedBookRentalsQuery,
      ({ query: { page, limit } }, { user }) => ({
        page: { page, limit },
        status: RentalStatusEnum.Rented,
        userId: ownerOf(user),
      }),
    ),
  },
  rentBook: {
    summary: "Fazer empréstimo de Livro.",
    description: "Dado um Livro válido, ele será emprestado.",
    roles: [UserRole.Admin, UserRole.Client],
    responses: {
      201: "Empréstimo criado com sucesso.",
      422: "Livro inválido.",
    },
    // A client rents for themselves
    run: bind(RentBookCommand, ({ body }, { user }) => ({
      rental: { ...body, userId: ownerOf(user) ?? body.userId },
    })),
  },
  returnBook: {
    summary: "Retornar Livro",
    description:
      "Administradores podem finalizar qualquer empréstimo; clientes, apenas os próprios.",
    roles: [UserRole.Admin, UserRole.Client],
    responses: { 200: "Empréstimo finalizado com sucesso." },
    run: bind(ReturnBookCommand, ({ params: { id } }, { user }) => ({
      id,
      ownerId: ownerOf(user),
    })),
  },
});
