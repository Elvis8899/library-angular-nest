import { bind, bindRoutes, readUpload } from "@elvis8899/kit-server";
import { bookRoutes, maxCoverBytes, UserRole } from "@library/contracts";
import "@modules/auth/checks/bindingOptions";
import { AddBookItem } from "@modules/book/commands/addBookItem.command";
import { ChangeBookCover } from "@modules/book/commands/changeBookCover.command";
import { CreateBookInfo } from "@modules/book/commands/createBookInfo.command";
import { DeleteBookInfo } from "@modules/book/commands/deleteBookInfo.command";
import { RemoveBookCover } from "@modules/book/commands/removeBookCover.command";
import { RemoveBookItem } from "@modules/book/commands/removeBookItem.command";
import { UpdateBookInfo } from "@modules/book/commands/updateBookInfo.command";
import { BookCoverQuery } from "@modules/book/queries/bookCover.query";
import { GetBookInfoByIdQuery } from "@modules/book/queries/getBookInfoById.query";
import { PaginatedBookInfosQuery } from "@modules/book/queries/paginatedBookInfos.query";

// The catalog is the admins'; everyone logged in reads it
const admins = [UserRole.Admin];

/** The book module's routes (Lending example). */
export const bookBindings = bindRoutes("Livros", bookRoutes, {
  bookInfos: {
    summary: "Listar Livros",
    run: bind(
      PaginatedBookInfosQuery,
      ({
        query: { page, limit, name, createdFrom, createdBefore, sortBy, order },
      }) => ({
        page: { page, limit },
        filters: { name, createdFrom, createdBefore, sortBy, order },
      }),
    ),
  },
  bookInfo: {
    summary: "Encontrar um Livro por ID",
    run: bind(GetBookInfoByIdQuery, ({ params: { id } }) => ({ id })),
  },
  createBookInfo: {
    summary: "Cria um Livro.",
    description: "Dado um Livro válido, ele será criado.",
    roles: admins,
    responses: { 201: "Livro criado com sucesso.", 422: "Livro inválido." },
    run: bind(CreateBookInfo, ({ body }) => ({ book: body })),
  },
  updateBookInfo: {
    summary: "Atualizar Livro",
    roles: admins,
    responses: {
      200: "Livro atualizado com sucesso.",
      422: "Livro inválido.",
    },
    run: bind(UpdateBookInfo, ({ params: { id }, body }) => ({
      id,
      changes: body,
    })),
  },
  deleteBookInfo: {
    summary: "Deletar Livro",
    roles: admins,
    responses: { default: "Livro excluído com sucesso.", 422: "Id inválido." },
    run: bind(DeleteBookInfo, ({ params: { id } }) => ({ id })),
  },
  addBookItem: {
    summary: "Adiciona um exemplar de um Livro",
    description: "Dado um Livro válido, ele terá um exemplar adicionado.",
    roles: admins,
    responses: { 201: "Exemplar do Livro criado com sucesso." },
    run: bind(AddBookItem, ({ body }) => ({ bookItem: body })),
  },
  removeBookItem: {
    summary: "Remove um exemplar de um Livro",
    description: "Dado um Livro válido, ele terá um exemplar removido.",
    roles: admins,
    responses: {
      200: "Exemplar do Livro removido com sucesso.",
      422: "Livro inválido.",
    },
    run: bind(RemoveBookItem, ({ params: { id } }) => ({ id })),
  },
  bookCover: {
    summary: "A capa de um Livro",
    description: "Para quem vê os livros. Leia em coverPath(livro).",
    // Each version has its own address (coverPath's ?v=), so the browser
    // keeps it for good; private, since it took a token
    headers: { "cache-control": "private, max-age=31536000, immutable" },
    responses: { 422: "Id inválido." },
    run: bind(BookCoverQuery, ({ params: { id } }) => ({ id })),
  },
  changeBookCover: {
    summary: "Trocar a capa de um Livro",
    description:
      "Multipart, com a imagem; o tipo vem dos bytes, não do nome. A capa anterior é apagada.",
    roles: admins,
    responses: {
      200: "Capa trocada.",
      403: "Só o administrador.",
      422: "Sem arquivo ou id inválido.",
    },
    run: bind(ChangeBookCover, async ({ params: { id } }, request) => ({
      id,
      upload: await readUpload(request, maxCoverBytes),
    })),
  },
  removeBookCover: {
    summary: "Tirar a capa de um Livro",
    roles: admins,
    responses: {
      200: "Capa removida.",
      403: "Só o administrador.",
      422: "Id inválido.",
    },
    run: bind(RemoveBookCover, ({ params: { id } }) => ({ id })),
  },
});
