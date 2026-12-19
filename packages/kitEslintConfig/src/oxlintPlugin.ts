// An Oxlint JS plugin, in ESLint's plugin format, with what Oxlint has no
// native rule for: kitOxlintConfig loads it as `kit`

interface Node {
  type: string;
  kind?: string;
}

interface Comment {
  value: string;
  loc: unknown;
}

export interface RuleContext {
  report: (
    problem: { messageId: string } & ({ node: Node } | { loc: unknown }),
  ) => void;
  sourceCode: { getAllComments: () => Comment[] };
}

// kitConfig's `MethodDefinition[kind='set']` in no-restricted-syntax
const noSetters = {
  meta: {
    type: "problem",
    docs: { description: "Property setters are not allowed" },
    messages: { setter: "Property setters are not allowed." },
    schema: [],
  },
  create: (context: RuleContext) => ({
    MethodDefinition: (node: Node) => {
      if (node.kind === "set") context.report({ node, messageId: "setter" });
    },
  }),
};

// eslint-comments' rule of that name, whose rules throw when they report
// under Oxlint's JS plugins. It asks a directive that turns rules off, not
// the one that turns them on again
const directive = /^\s*(?:eslint|oxlint)-disable(?:-next-line|-line)?(?:\s|$)/;
const described = /\s-{2,}\s+\S/;
const requireDescription = {
  meta: {
    type: "suggestion",
    docs: { description: "A disable directive says why" },
    messages: {
      noReason:
        "Say why the rule is off here: `eslint-disable-next-line some-rule -- the reason`.",
    },
    schema: [],
  },
  create: (context: RuleContext) => ({
    Program: () => {
      for (const { value, loc } of context.sourceCode.getAllComments())
        if (directive.test(value) && !described.test(value))
          context.report({ loc, messageId: "noReason" });
    },
  }),
};

export default {
  meta: { name: "kit" },
  rules: { "no-setters": noSetters, "require-description": requireDescription },
};
