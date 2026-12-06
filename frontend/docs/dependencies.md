# Dependencies

This app has third-party dependencies (both production and development). These dependencies are listed in `package.json`.

## Highlighted dependencies

- [@angular/material](https://material.angular.dev): Material 3 components and theming.
- [@ngx-translate/core](https://www.npmjs.com/package/@ngx-translate/core): Internationalization (i18n) library for Angular applications.
- [sanitize.css](https://github.com/csstools/sanitize.css): A modern CSS reset.

## Dev Dependencies

- [@elvis8899/kit-angular-testing](../../packages/kitAngularTesting/README.md): The kit's test helpers: a TestBed wrapper with Spectator's API, DOM matchers, `apiTesting()` and `apiCall()`.
- [@elvis8899/kit-eslint-config](../../packages/kitEslintConfig/README.md): The kit's lint presets: Oxlint's Angular preset and the templates' ESLint config.
- [oxlint](https://oxc.rs/docs/guide/usage/linter.html) and [oxlint-tsgolint](https://www.npmjs.com/package/oxlint-tsgolint): The linter, type-aware through TypeScript 7.
- [eslint](https://www.npmjs.com/package/eslint): Lints the Angular templates, which Oxlint can't parse.
- [jiti](https://www.npmjs.com/package/jiti): Lets ESLint load its TypeScript config (`eslint.config.mts`).
- [husky](https://www.npmjs.com/package/husky): Git hooks tool to enforce code standards.
- [prettier](https://www.npmjs.com/package/prettier): Code formatter for consistent style.
- [pretty-quick](https://www.npmjs.com/package/pretty-quick): Runs Prettier on staged files.
- [stylelint](https://www.npmjs.com/package/stylelint): Linter for CSS/SCSS.
- [typescript](https://www.npmjs.com/package/typescript): Superset of JavaScript that adds static types.
