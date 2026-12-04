// An Oxlint JS plugin, in ESLint's plugin format, with what Oxlint has no
// native rule for: kitOxlintConfig loads it as `kit`

interface Node {
  type: string;
  kind?: string;
}

export interface RuleContext {
  report: (problem: { node: Node; messageId: string }) => void;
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

export default { meta: { name: "kit" }, rules: { "no-setters": noSetters } };
