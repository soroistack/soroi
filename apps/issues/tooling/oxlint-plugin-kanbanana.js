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

// Effects and client-side queries need a reason, because page data comes from route loaders
// and most effects have a better tool. See AGENTS.md "Data flow".
const REASONS = [
  { names: ["useEffect", "useLayoutEffect"], prefix: "effect:" },
  { names: ["useQuery"], prefix: "client-query:" },
];

function calleeName(callee) {
  if (callee.type === "Identifier") return callee.name;
  if (
    callee.type === "MemberExpression" &&
    callee.property.type === "Identifier"
  ) {
    return callee.property.name;
  }
  return null;
}

// The statement that holds the call, directly inside a block or the file.
function statementOf(node) {
  let current = node;
  while (
    current.parent &&
    current.parent.type !== "BlockStatement" &&
    current.parent.type !== "Program" &&
    current.parent.type !== "StaticBlock"
  ) {
    current = current.parent;
  }
  return current;
}

const explainedHooks = {
  meta: {
    type: "problem",
    messages: {
      missing:
        "Put a `// {{prefix}} <reason>` comment right above this {{name}} call. Prefer a route loader, derived state or an event handler.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    const pattern = (names) => new RegExp(`\\b(${names.join("|")})\\(`);

    // A reason may cover a run of statements of the same kind that follow it.
    function explained(statement, rule) {
      const comments = source.getCommentsBefore(statement);
      if (comments.length > 0) {
        return comments[0].value.trim().startsWith(rule.prefix);
      }
      const body = statement.parent?.body;
      if (!Array.isArray(body)) return false;
      const previous = body[body.indexOf(statement) - 1];
      if (!previous || !pattern(rule.names).test(source.getText(previous))) {
        return false;
      }
      return explained(previous, rule);
    }

    return {
      CallExpression(node) {
        const name = calleeName(node.callee);
        const rule = REASONS.find((entry) => entry.names.includes(name));
        if (!rule) return;
        if (explained(statementOf(node), rule)) return;
        context.report({
          node,
          messageId: "missing",
          data: { prefix: rule.prefix, name },
        });
      },
    };
  },
};

export default {
  meta: { name: "kanbanana" },
  rules: {
    "no-classes": noClasses,
    "no-decorators": noDecorators,
    "explained-hooks": explainedHooks,
  },
};
