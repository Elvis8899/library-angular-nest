// The source of the translation keys, with pages.pt-BR.ts: TranslationKey is
// derived from both, and every other language must have the same keys. This
// half is in the bundle: what the login and the layout show.
// No imports, so the template check (translationKeys.spec.ts) can read it too.
export const ptBR = {
  app: {
    name: "Biblioteca",
    home: "Página Inicial",
    languageNotLoaded:
      "Não foi possível carregar o idioma. Recarregue a página para usá-lo.",
  },
  nav: {
    users: "Usuários",
    audit: "Auditoria",
    groups: {
      admin: "Administração",
    },
    // Lending example
    books: "Livros",
    rentals: "Empréstimos",
    logout: "Sair",
    toggleMenu: "Mostrar ou esconder o menu",
    openMenu: "Abrir menu",
    closeMenu: "Fechar menu",
  },
  theme: {
    label: "Tema",
    auto: "Automático",
    light: "Claro",
    dark: "Escuro",
  },
  language: {
    label: "Idioma",
  },
  roles: {
    admin: "Administrador",
    client: "Cliente",
  },
  unsavedChanges: {
    title: "Descartar alterações?",
    page: "Há alterações não salvas. Descartá-las e sair?",
    dialog:
      "O que você preencheu ou mudou aqui ainda não foi salvo. Descartar e fechar?",
    discard: "Descartar",
  },
  common: {
    back: "Voltar",
    cancel: "Cancelar",
    close: "Fechar",
    confirm: "Confirmar",
    createdOn: "Criado em",
    email: "Email",
    loading: "Carregando",
    name: "Nome",
    noResults: "Nenhum resultado",
    password: "Senha",
    save: "Salvar",
    scrollableTable: "Tabela: role para ver mais",
    moreActions: "Mais ações",
    moreInfo: "Mais informações",
    // Lending example: only its pages use these
    actions: "Ações",
    book: "Livro",
    remove: "Remover",
  },
  validation: {
    email: {
      required: "Informe o email",
      invalid: "Informe um email válido",
    },
    name: {
      required: "Informe o nome",
    },
    password: {
      required: "Informe a senha",
    },
  },
  auth: {
    logout: {
      inProgress: "Saindo…",
    },
    login: {
      title: "Login",
      subtitle: "Entre com seu email e senha",
    },
    password: {
      show: "Mostrar senha",
      hide: "Esconder senha",
    },
    // The header's Trocar senha: this tab goes on, the other sessions end
    changePassword: {
      open: "Trocar senha",
      title: "Trocar senha",
      intro:
        "Sua sessão nos outros navegadores e dispositivos será encerrada; esta continua.",
      current: "Senha atual",
      currentRequired: "Informe a senha atual",
      new: "Nova senha",
      newHint: "Pelo menos {{min}} caracteres",
      action: "Trocar",
      changed: "Senha trocada.",
    },
    // A changed access (a new role) no longer opens the page: home
    accessLost: "Seu acesso mudou e não abre mais esta página.",
  },
  // The API's error codes (the contracts' errorCodes);
  // the error interceptor shows these instead of the API's message
  // The API sends its errors' texts in each language; this one is for a
  // failure without its answer (a proxy's page, no network)
  errors: {
    unknown: "Algo deu errado. Tente novamente.",
  },
  update: {
    available: "Uma nova versão está disponível.",
    reload: "Atualizar",
  },
  searchSelect: {
    search: "Digite para filtrar",
    found: "Opções encontradas: {{count}}",
    none: "Nada encontrado.",
    inactive: "inativo",
  },
  paginator: {
    itemsPerPage: "Itens por página",
    nextPage: "Próxima página",
    previousPage: "Página anterior",
    firstPage: "Primeira página",
    lastPage: "Última página",
    empty: "0 de {{length}}",
    range: "{{start}} – {{end}} de {{length}}",
  },
};
