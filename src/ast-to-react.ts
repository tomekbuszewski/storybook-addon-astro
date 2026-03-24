import type {
  AttributeNode,
  ComponentNode,
  CustomElementNode,
  ElementNode,
  ExpressionNode,
  FragmentNode,
  Node,
  TextNode,
} from "@astrojs/compiler/types";

import type { ScriptInfo, WalkContext } from "./types";

const filters = {
  hasDefVars: (node: AttributeNode | undefined) => node?.name === "define:vars",
  hasName: (node: AttributeNode | undefined) => node?.name === "name",
  isText: (node: Node): node is TextNode => node.type === "text",
};

function findSetHtml(attributes: AttributeNode[]): string | null {
  const attr = attributes.find(a => a.name === "set:html");
  if (!attr) return null;
  return rewriteAstroProps(attr.value);
}

function filterDirectives(attributes: AttributeNode[]): AttributeNode[] {
  return attributes.filter(a => !a.name.startsWith("set:"));
}

function elementToReact(node: ElementNode, ctx: WalkContext): string {
  if (node.name === "slot") {
    const nameAttr = node.attributes.find(filters.hasName);

    if (nameAttr) {
      ctx.slotNames.push(nameAttr.value);
      return `props["slot:${nameAttr.value}"]`;
    }
    return "props.children";
  }

  if (node.name === "style") {
    const cssText = node.children
      .filter(filters.isText)
      .map(c => c.value)
      .join("");
    ctx.styles.push(cssText);
    return "";
  }

  if (node.name === "script") {
    const content = node.children
      .filter(filters.isText)
      .map(c => c.value)
      .join("");
    const defineVarsAttr = node.attributes.find(filters.hasDefVars);
    const script: ScriptInfo = { content };

    if (defineVarsAttr) {
      script.defineVars = rewriteAstroProps(defineVarsAttr.value);
    }
    ctx.scripts.push(script);
    return "";
  }

  const setHtmlExpr = findSetHtml(node.attributes);

  if (setHtmlExpr) {
    const extras = { dangerouslySetInnerHTML: `{ __html: ${setHtmlExpr} }` };
    const attrs = attrsToReact(filterDirectives(node.attributes), ctx, extras);
    return `React.createElement("${node.name}", ${attrs})`;
  }

  const attrs = attrsToReact(filterDirectives(node.attributes), ctx);
  const children = childrenToReact(node.children, ctx);
  return `React.createElement("${node.name}", ${attrs}${children})`;
}

function componentToReact(node: ComponentNode, ctx: WalkContext): string {
  const attrs = attrsToReact(node.attributes, ctx);
  const children = childrenToReact(node.children, ctx);
  return `React.createElement(${node.name}, ${attrs}${children})`;
}

function customElementToReact(
  node: CustomElementNode,
  ctx: WalkContext,
): string {
  const { attributes, name } = node;
  const attrs = attrsToReact(attributes, ctx);
  const children = childrenToReact(node.children, ctx);

  return `React.createElement("${name}", ${attrs}${children})`;
}

function fragmentToReact(node: FragmentNode, ctx: WalkContext): string {
  const setHtmlExpr = findSetHtml(node.attributes);

  if (setHtmlExpr) {
    const extras = { dangerouslySetInnerHTML: `{ __html: ${setHtmlExpr} }` };
    const attrs = attrsToReact([], ctx, extras);
    return `React.createElement("span", ${attrs})`;
  }

  const children = childrenToReact(node.children, ctx);

  return `React.createElement(React.Fragment, null${children})`;
}

function expressionToReact(node: ExpressionNode): string {
  const expr = node.children
    .filter(filters.isText)
    .map(c => c.value)
    .join("");

  return rewriteAstroProps(expr);
}

function textToReact(node: TextNode): string {
  const text = node.value;

  if (!text.trim()) return "";

  return JSON.stringify(text);
}

function rewriteAstroProps(expr: string): string {
  return expr.replace(/Astro\.props/g, "props");
}

function reactAttrName(name: string): string {
  const HTML_TO_REACT_ATTRS: Record<string, string> = {
    autocomplete: "autoComplete",
    autofocus: "autoFocus",
    cellpadding: "cellPadding",
    cellspacing: "cellSpacing",
    class: "className",
    "class:list": "className",
    colspan: "colSpan",
    crossorigin: "crossOrigin",
    enctype: "encType",
    for: "htmlFor",
    maxlength: "maxLength",
    readonly: "readOnly",
    rowspan: "rowSpan",
    tabindex: "tabIndex",
  };

  return HTML_TO_REACT_ATTRS[name] || name;
}

function attrsToReact(
  attributes: AttributeNode[],
  ctx: WalkContext,
  extras?: Record<string, string>,
): string {
  const parts: string[] = [];

  for (const attr of attributes) {
    const { kind, value, name } = attr;
    const reactName = reactAttrName(name);
    const isClassList = name === "class:list";

    switch (kind) {
      case "quoted":
        parts.push(`"${reactName}": ${JSON.stringify(value)}`);
        break;
      case "expression": {
        const expr = rewriteAstroProps(value);
        if (isClassList) {
          ctx.needsClsx = true;
          parts.push(`"${reactName}": clsx(${expr})`);
        } else {
          parts.push(`"${reactName}": ${expr}`);
        }
        break;
      }
      case "empty":
        parts.push(`"${reactName}": true`);
        break;
      case "spread":
        parts.push(`...${rewriteAstroProps(name)}`);
        break;
      case "shorthand":
        parts.push(`"${reactAttrName(name)}": ${rewriteAstroProps(attr.name)}`);
        break;
      case "template-literal":
        parts.push(`"${reactAttrName(name)}": \`${rewriteAstroProps(value)}\``);
        break;
    }
  }

  if (extras) {
    for (const [key, val] of Object.entries(extras)) {
      parts.push(`"${key}": ${val}`);
    }
  }

  if (parts.length === 0) return "null";

  return `{${parts.join(", ")}}`;
}

function childrenToReact(children: Node[], ctx: WalkContext): string {
  const childExprs = children.map(c => nodeToReact(c, ctx)).filter(Boolean);

  if (childExprs.length === 0) {
    return "";
  }

  return `, ${childExprs.join(", ")}`;
}

export function nodeToReact(node: Node, ctx: WalkContext): string {
  switch (node.type) {
    case "element":
      return elementToReact(node, ctx);
    case "component":
      return componentToReact(node, ctx);
    case "custom-element":
      return customElementToReact(node, ctx);
    case "fragment":
      return fragmentToReact(node, ctx);
    case "expression":
      return expressionToReact(node);
    case "text":
      return textToReact(node);
    default:
      return "";
  }
}
