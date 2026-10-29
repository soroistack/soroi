// Project rules oxlint has no built-in for. See AGENTS.md "Code style".
const noClasses = {
  meta: {
    type: "problem",
    messages: { noClass: "No classes. Use plain functions and objects." },
  },
  create(context) {
    const report = (node) => context.report({ node, messageId: "noClass" });
    return { ClassDeclaration: report, ClassExpression: report };
  },
};

const noDecorators = {
  meta: { type: "problem", messages: { noDecorator: "No decorators." } },
  create(context) {
    return {
      Decorator: (node) => context.report({ node, messageId: "noDecorator" }),
    };
  },
};

export default {
  meta: { name: "orbit" },
  rules: { "no-classes": noClasses, "no-decorators": noDecorators },
};
