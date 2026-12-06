// A component's inline template, which the processor lints as its .html
declare const Component: (options: object) => ClassDecorator;

// eslint-disable-next-line @typescript-eslint/no-extraneous-class -- Oxlint's
@Component({ selector: "app-inline", template: `<img src="cadeira.png" />` })
export class InlineComponent {}
