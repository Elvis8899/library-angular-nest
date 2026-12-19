import { CoreTranslations } from "@app/shared/i18n/translations/translationKey";

// Typed as pt-BR's shape, so a missing or extra key fails the build
export const enUS: CoreTranslations = {
  app: {
    name: "Library",
    home: "Home",
    languageNotLoaded:
      "The language could not be loaded. Reload the page to use it.",
  },
  nav: {
    users: "Users",
    audit: "Audit",
    groups: {
      admin: "Administration",
    },
    // Lending example
    books: "Books",
    rentals: "Rentals",
    logout: "Logout",
    toggleMenu: "Toggle menu",
    openMenu: "Open menu",
    closeMenu: "Close menu",
  },
  theme: {
    label: "Theme",
    auto: "Automatic",
    light: "Light",
    dark: "Dark",
  },
  language: {
    label: "Language",
  },
  roles: {
    admin: "Admin",
    client: "Client",
  },
  unsavedChanges: {
    title: "Discard changes?",
    page: "There are unsaved changes. Discard them and leave?",
    dialog:
      "What you filled in or changed here isn't saved yet. Discard it and close?",
    discard: "Discard",
  },
  common: {
    back: "Back",
    cancel: "Cancel",
    close: "Close",
    confirm: "Confirm",
    createdOn: "Created on",
    email: "Email",
    loading: "Loading",
    name: "Name",
    noResults: "No results",
    password: "Password",
    save: "Save",
    scrollableTable: "Table: scroll for more",
    moreActions: "More actions",
    moreInfo: "More information",
    // Lending example: only its pages use these
    actions: "Actions",
    book: "Book",
    remove: "Remove",
  },
  validation: {
    email: {
      required: "Email is required",
      invalid: "Enter a valid email",
    },
    name: {
      required: "Name is required",
    },
    password: {
      required: "Password is required",
    },
  },
  auth: {
    logout: {
      inProgress: "Logging out…",
    },
    login: {
      title: "Login",
      subtitle: "Sign in with your email and password",
    },
    password: {
      show: "Show password",
      hide: "Hide password",
    },
    changePassword: {
      open: "Change password",
      title: "Change password",
      intro:
        "Your sessions in other browsers and devices will end; this one goes on.",
      current: "Current password",
      currentRequired: "Enter your current password",
      new: "New password",
      newHint: "At least {{min}} characters",
      action: "Change",
      changed: "Password changed.",
    },
    accessLost: "Your access changed and no longer opens this page.",
  },
  // The API sends its errors' texts in each language; this one is for a
  // failure without its answer (a proxy's page, no network)
  errors: {
    unknown: "Something went wrong. Please try again.",
  },
  update: {
    available: "A new version is available.",
    reload: "Reload",
  },
  searchSelect: {
    search: "Type to filter",
    found: "Options found: {{count}}",
    none: "Nothing found.",
    inactive: "inactive",
  },
  paginator: {
    itemsPerPage: "Items per page",
    nextPage: "Next page",
    previousPage: "Previous page",
    firstPage: "First page",
    lastPage: "Last page",
    empty: "0 of {{length}}",
    range: "{{start}} – {{end}} of {{length}}",
  },
};
