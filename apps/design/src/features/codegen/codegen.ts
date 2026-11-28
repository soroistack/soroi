import type {
  DesignDocument,
  DesignNode,
  TextStyleValue,
} from "~/features/design/design";
import {
  borderWidthClass,
  fontSizeClass,
  fontWeightClass,
  leadingClass,
  opacityClass,
  radiusClass,
  slug,
  spacingClass,
  trackingClass,
} from "~/features/codegen/tailwind-scale";
import { fontStack } from "~/features/design/design";
import { childrenOf, pascalName } from "~/features/design/tree";

export type CodeFile = { path: string; content: string };

export type CodeResult = {
  files: CodeFile[];
  // Hex colors that are not tokens. They come out as arbitrary values until someone makes them tokens.
  rawColors: string[];
};

type Context = {
  doc: DesignDocument;
  byId: Map<string, DesignNode>;
  componentNames: Map<string, string>;
  rawColors: Set<string>;
  fonts: Set<string>;
};

function createContext(doc: DesignDocument): Context {
  const byId = new Map(doc.nodes.map((node) => [node.id, node]));
  const componentNames = new Map<string, string>();
  const used = new Set<string>();
  for (const node of doc.nodes) {
    if (!node.props.isComponent) continue;
    let name = pascalName(node.name);
    for (let index = 2; used.has(name); index++)
      name = `${pascalName(node.name)}${index}`;
    used.add(name);
    componentNames.set(node.id, name);
  }
  return { doc, byId, componentNames, rawColors: new Set(), fonts: new Set() };
}

function colorClass(
  ctx: Context,
  prefix: "bg" | "text" | "border",
  color: string,
) {
  if (color.startsWith("$")) return `${prefix}-${color.slice(1)}`;
  ctx.rawColors.add(color.toLowerCase());
  return `${prefix}-[${color.toLowerCase()}]`;
}

function textStyleOf(ctx: Context, name: string | undefined) {
  if (!name) return undefined;
  const token = ctx.doc.tokens.find(
    (item) => item.kind === "text" && item.name === name,
  );
  return token?.value as TextStyleValue | undefined;
}

// Classes that place the node inside its parent: absolute position, or flex sizing.
function placementClasses(
  node: DesignNode,
  parent: DesignNode | undefined,
  isRoot: boolean,
) {
  if (isRoot || !parent) return [];
  const layout = parent.props.layout;
  if (!layout)
    return [
      "absolute",
      spacingClass("left", node.x),
      spacingClass("top", node.y),
    ];
  const sizing = node.props.sizing;
  const classes: string[] = [];
  const mainIsWidth = layout.mode === "row";
  const main = mainIsWidth ? sizing?.w : sizing?.h;
  const cross = mainIsWidth ? sizing?.h : sizing?.w;
  if (main === "fill") classes.push("flex-1");
  else if ((main ?? "fixed") === "fixed") classes.push("shrink-0");
  if (cross === "fill" && layout.align !== "stretch")
    classes.push("self-stretch");
  return classes;
}

function sizeClasses(
  node: DesignNode,
  parent: DesignNode | undefined,
  isRoot: boolean,
) {
  const sizing = node.props.sizing;
  const defaultMode = node.type === "text" ? "hug" : "fixed";
  const w = sizing?.w ?? defaultMode;
  const h = sizing?.h ?? defaultMode;
  const classes: string[] = [];
  const parentLayout = isRoot ? undefined : parent?.props.layout;
  if (w === "fixed") classes.push(spacingClass("w", node.width));
  if (w === "fill" && !parentLayout) classes.push("w-full");
  if (h === "fixed")
    classes.push(
      isRoot && node.props.layout
        ? spacingClass("min-h", node.height)
        : spacingClass("h", node.height),
    );
  if (h === "fill" && !parentLayout) classes.push("h-full");
  return classes;
}

function boxClasses(ctx: Context, node: DesignNode) {
  const { props } = node;
  const classes: string[] = [];
  if (props.layout) {
    const { mode, gap, padding, align, justify, wrap } = props.layout;
    classes.push("flex");
    if (mode === "column") classes.push("flex-col");
    if (wrap) classes.push("flex-wrap");
    if (gap > 0) classes.push(spacingClass("gap", gap));
    classes.push(...paddingClasses(padding));
    if (align !== "stretch") classes.push(`items-${align}`);
    if (justify !== "start") classes.push(`justify-${justify}`);
  } else if (
    node.type === "frame" &&
    childrenOf(ctx.doc.nodes, node.id).length > 0
  ) {
    classes.push("relative");
  }
  if (props.fill) classes.push(colorClass(ctx, "bg", props.fill));
  if (props.stroke && props.stroke.width > 0) {
    classes.push(
      borderWidthClass(props.stroke.width),
      colorClass(ctx, "border", props.stroke.color),
    );
  }
  if (node.type === "ellipse") classes.push("rounded-full");
  else if (props.radius) {
    const radius = radiusClass(props.radius, node.width, node.height);
    if (radius) classes.push(radius);
  }
  if (props.shadow) classes.push(`shadow-${props.shadow}`);
  if (props.clip) classes.push("overflow-hidden");
  if (props.opacity !== undefined && props.opacity < 1)
    classes.push(opacityClass(props.opacity));
  return classes;
}

// The shortest padding classes: p, then px/py, then single sides.
function paddingClasses([top, right, bottom, left]: [
  number,
  number,
  number,
  number,
]) {
  if (top === right && right === bottom && bottom === left)
    return top > 0 ? [spacingClass("p", top)] : [];
  const classes: string[] = [];
  if (left === right) {
    if (left > 0) classes.push(spacingClass("px", left));
  } else {
    if (left > 0) classes.push(spacingClass("pl", left));
    if (right > 0) classes.push(spacingClass("pr", right));
  }
  if (top === bottom) {
    if (top > 0) classes.push(spacingClass("py", top));
  } else {
    if (top > 0) classes.push(spacingClass("pt", top));
    if (bottom > 0) classes.push(spacingClass("pb", bottom));
  }
  return classes;
}

function textClasses(ctx: Context, node: DesignNode) {
  const { props } = node;
  const style = textStyleOf(ctx, props.textStyle);
  const classes: string[] = [];
  const family = props.fontFamily ?? style?.fontFamily;
  if (family) {
    ctx.fonts.add(family);
    classes.push(`font-${slug(family)}`);
  }
  if (style && props.textStyle) classes.push(`text-${props.textStyle}`);
  if (props.fontSize !== undefined) classes.push(fontSizeClass(props.fontSize));
  else if (!style) classes.push("text-base");
  const weight = props.fontWeight ?? (style ? undefined : 400);
  if (weight !== undefined && weight !== 400)
    classes.push(fontWeightClass(weight));
  if (props.lineHeight !== undefined)
    classes.push(leadingClass(props.lineHeight));
  if (props.letterSpacing !== undefined && props.letterSpacing !== 0)
    classes.push(trackingClass(props.letterSpacing));
  if (props.color) classes.push(colorClass(ctx, "text", props.color));
  if (props.textAlign && props.textAlign !== "left")
    classes.push(`text-${props.textAlign}`);
  return classes;
}

function escapeText(value: string) {
  return value.replace(/[{}<>]/g, (char) => `{"${char}"}`);
}

function indent(level: number) {
  return "  ".repeat(level);
}

type Emit = {
  // Text node id -> prop name, when emitting a component.
  textProps?: Map<string, string>;
  usedComponents: Set<string>;
  // lucide-react component names the file imports.
  usedIcons: Set<string>;
};

function emitNode(
  ctx: Context,
  node: DesignNode,
  parent: DesignNode | undefined,
  level: number,
  isRoot: boolean,
  emit: Emit,
  rootClassProp = false,
): string {
  if (node.props.hidden) return "";
  const placement = placementClasses(node, parent, isRoot);

  // An instance, or a main component that sits inside another layer, renders as <Name />.
  const componentRef =
    node.type === "instance"
      ? node.props.componentId
      : !isRoot && node.props.isComponent
        ? node.id
        : undefined;
  if (node.type === "instance" || componentRef) {
    const component = componentRef ? ctx.byId.get(componentRef) : undefined;
    const name = component ? ctx.componentNames.get(component.id) : undefined;
    if (!component || !name)
      return `${indent(level)}{/* ${node.name}: the main component is gone */}`;
    emit.usedComponents.add(component.id);
    const attributes: string[] = [];
    const textProps = componentTextProps(ctx, component);
    for (const [textId, propName] of textProps) {
      const override = node.props.overrides?.[textId]?.content;
      if (override !== undefined)
        attributes.push(`${propName}=${JSON.stringify(override)}`);
    }
    if (placement.length > 0)
      attributes.push(`className="${placement.join(" ")}"`);
    return `${indent(level)}<${name}${attributes.length > 0 ? ` ${attributes.join(" ")}` : ""} />`;
  }

  const classes = [
    ...placement,
    ...sizeClasses(node, parent, isRoot),
    ...boxClasses(ctx, node),
    ...(node.type === "text" ? textClasses(ctx, node) : []),
  ];
  const classAttribute = rootClassProp
    ? ` className={\`${classes.join(" ")} \${className}\`}`
    : classes.length > 0
      ? ` className="${classes.join(" ")}"`
      : "";

  if (node.type === "text") {
    const propName = emit.textProps?.get(node.id);
    const body = propName
      ? `{${propName}}`
      : escapeText(node.props.content ?? "")
          .split("\n")
          .join("<br />");
    return `${indent(level)}<p${classAttribute}>${body}</p>`;
  }

  if (node.type === "icon") {
    const name = pascalName(node.props.icon ?? "circle-help", "Icon");
    emit.usedIcons.add(name);
    const size =
      node.width === node.height
        ? [spacingClass("size", node.width)]
        : sizeClasses(node, parent, isRoot);
    const color = node.props.color
      ? [colorClass(ctx, "text", node.props.color)]
      : [];
    const iconClasses = [...placement, ...size, ...color];
    const stroke =
      node.props.strokeWidth && node.props.strokeWidth !== 2
        ? ` strokeWidth={${node.props.strokeWidth}}`
        : "";
    return `${indent(level)}<${name} className="${iconClasses.join(" ")}"${stroke} />`;
  }

  if (node.type === "image") {
    const imageClasses = [
      ...classes,
      node.props.fit === "contain" ? "object-contain" : "object-cover",
    ];
    return `${indent(level)}<img src=${JSON.stringify(node.props.src ?? "")} alt=${JSON.stringify(node.props.alt ?? "")} className="${imageClasses.join(" ")}" />`;
  }

  const children =
    node.type === "frame"
      ? childrenOf(ctx.doc.nodes, node.id).filter(
          (child) => !child.props.hidden,
        )
      : [];
  if (children.length === 0) return `${indent(level)}<div${classAttribute} />`;
  const inner = children
    .map((child) => emitNode(ctx, child, node, level + 1, false, emit))
    .join("\n");
  return `${indent(level)}<div${classAttribute}>\n${inner}\n${indent(level)}</div>`;
}

function componentTextProps(ctx: Context, component: DesignNode) {
  const result = new Map<string, string>();
  const used = new Set(["className"]);
  const walk = (parentId: string) => {
    for (const child of childrenOf(ctx.doc.nodes, parentId)) {
      if (child.type === "text") {
        const base = camelName(child.name);
        let name = base;
        for (let index = 2; used.has(name); index++) name = `${base}${index}`;
        used.add(name);
        result.set(child.id, name);
      }
      if (child.type === "frame") walk(child.id);
    }
  };
  if (component.type === "text")
    result.set(component.id, camelName(component.name));
  walk(component.id);
  return result;
}

function camelName(name: string) {
  const pascal = pascalName(name, "Text");
  return pascal[0]!.toLowerCase() + pascal.slice(1);
}

function importLines(
  ctx: Context,
  emit: Emit,
  fromDir: "components" | "screens",
  self?: string,
) {
  const icons =
    emit.usedIcons.size > 0
      ? [
          `import { ${[...emit.usedIcons].sort().join(", ")} } from "lucide-react";`,
        ]
      : [];
  const components = [...emit.usedComponents]
    .filter((id) => id !== self)
    .map((id) => ctx.componentNames.get(id)!)
    .sort()
    .map((name) =>
      fromDir === "components"
        ? `import { ${name} } from "./${name}";`
        : `import { ${name} } from "../components/${name}";`,
    );
  return [...icons, ...components];
}

function componentFile(ctx: Context, component: DesignNode): CodeFile {
  const name = ctx.componentNames.get(component.id)!;
  const textProps = componentTextProps(ctx, component);
  const emit: Emit = {
    textProps,
    usedComponents: new Set(),
    usedIcons: new Set(),
  };
  const body = emitNode(ctx, component, undefined, 2, true, emit, true);
  const defaults = [...textProps].map(([id, prop]) => {
    const text = ctx.byId.get(id)?.props.content ?? "";
    return `${prop} = ${JSON.stringify(text)}`;
  });
  const types = [...textProps.values()].map((prop) => `${prop}?: string`);
  const params = [...defaults, 'className = ""'].join(", ");
  const typeList = [...types, "className?: string"].join("; ");
  const imports = importLines(ctx, emit, "components", component.id);
  const description = component.props.description
    ? `// ${component.props.description}\n`
    : "";
  const content = `${imports.length > 0 ? `${imports.join("\n")}\n\n` : ""}${description}export function ${name}({ ${params} }: { ${typeList} }) {\n  return (\n${body}\n  );\n}\n`;
  return { path: `components/${name}.tsx`, content };
}

function screenFile(ctx: Context, screen: DesignNode, name: string): CodeFile {
  const emit: Emit = { usedComponents: new Set(), usedIcons: new Set() };
  const body = emitNode(ctx, screen, undefined, 2, true, emit);
  const imports = importLines(ctx, emit, "screens");
  const content = `${imports.length > 0 ? `${imports.join("\n")}\n\n` : ""}export function ${name}() {\n  return (\n${body}\n  );\n}\n`;
  return { path: `screens/${name}.tsx`, content };
}

function themeFile(ctx: Context): CodeFile {
  const lines: string[] = [];
  const families = [...ctx.fonts].sort();
  for (const token of ctx.doc.tokens) {
    if (token.kind === "text" && !families.includes(token.value.fontFamily))
      families.push(token.value.fontFamily);
  }
  const theme: string[] = [];
  for (const token of ctx.doc.tokens) {
    if (token.kind === "color")
      theme.push(`  --color-${token.name}: ${token.value};`);
  }
  for (const family of families)
    theme.push(`  --font-${slug(family)}: ${fontStack(family)};`);
  for (const token of ctx.doc.tokens) {
    if (token.kind !== "text") continue;
    const { fontSize, lineHeight, letterSpacing, fontWeight } = token.value;
    theme.push(`  --text-${token.name}: ${fontSize / 16}rem;`);
    theme.push(`  --text-${token.name}--line-height: ${lineHeight};`);
    if (letterSpacing)
      theme.push(`  --text-${token.name}--letter-spacing: ${letterSpacing}em;`);
    if (fontWeight !== 400)
      theme.push(`  --text-${token.name}--font-weight: ${fontWeight};`);
  }
  for (const family of families) {
    lines.push(
      `@import url("https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@100..900&display=swap");`,
    );
  }
  lines.push('@import "tailwindcss";', "", "@theme {", ...theme, "}");
  return { path: "theme.css", content: `${lines.join("\n")}\n` };
}

function screensOf(doc: DesignDocument) {
  return doc.pages.flatMap((page) =>
    childrenOf(doc.nodes, null, page.id).filter(
      (node) => node.type === "frame" && !node.props.isComponent,
    ),
  );
}

// The whole project: theme.css, one file per component, one file per top-level frame.
export function generateProjectCode(doc: DesignDocument): CodeResult {
  const ctx = createContext(doc);
  const components = doc.nodes.filter((node) => node.props.isComponent);
  const screenNames = new Set<string>();
  const files = [
    ...components.map((component) => componentFile(ctx, component)),
    ...screensOf(doc).map((screen) => {
      let name = pascalName(screen.name, "Screen");
      for (
        let index = 2;
        screenNames.has(name) || ctx.componentNames.has(name);
        index++
      )
        name = `${pascalName(screen.name, "Screen")}${index}`;
      screenNames.add(name);
      return screenFile(ctx, screen, name);
    }),
  ];
  return {
    files: [themeFile(ctx), ...files],
    rawColors: [...ctx.rawColors].sort(),
  };
}

// Code for one layer: its component file, or a file that wraps the layer, plus the components it uses.
export function generateNodeCode(
  doc: DesignDocument,
  nodeId: string,
): CodeResult | null {
  const ctx = createContext(doc);
  const target = ctx.byId.get(nodeId);
  if (!target) return null;
  const root =
    target.type === "instance" && target.props.componentId
      ? ctx.byId.get(target.props.componentId)
      : target;
  if (!root) return null;
  const files: CodeFile[] = [];
  const done = new Set<string>();
  const addComponent = (id: string) => {
    if (done.has(id)) return;
    done.add(id);
    const component = ctx.byId.get(id);
    if (!component) return;
    const file = componentFile(ctx, component);
    files.push(file);
    for (const used of usedComponentIds(ctx, component)) addComponent(used);
  };
  if (root.props.isComponent) addComponent(root.id);
  else {
    const screen = screenFile(ctx, root, pascalName(root.name, "Screen"));
    files.push(screen);
    for (const used of usedComponentIds(ctx, root)) addComponent(used);
  }
  return {
    files: [...files, themeFile(ctx)],
    rawColors: [...ctx.rawColors].sort(),
  };
}

function usedComponentIds(ctx: Context, root: DesignNode) {
  const ids = new Set<string>();
  const walk = (node: DesignNode) => {
    if (node.id !== root.id) {
      if (node.type === "instance" && node.props.componentId)
        ids.add(node.props.componentId);
      if (node.props.isComponent) {
        ids.add(node.id);
        return;
      }
    }
    for (const child of childrenOf(ctx.doc.nodes, node.id)) walk(child);
  };
  walk(root);
  return ids;
}

// The Tailwind classes codegen gives one layer, grouped for the dev mode inspector.
export function classesForNode(doc: DesignDocument, nodeId: string) {
  const ctx = createContext(doc);
  const node = ctx.byId.get(nodeId);
  if (!node) return null;
  const parent = node.parentId ? ctx.byId.get(node.parentId) : undefined;
  const isRoot = !parent;
  const groups = {
    placement: placementClasses(node, parent, isRoot),
    size: sizeClasses(node, parent, isRoot),
    box: node.type === "instance" ? [] : boxClasses(ctx, node),
    text: node.type === "text" ? textClasses(ctx, node) : [],
  };
  return { groups, all: Object.values(groups).flat() };
}
