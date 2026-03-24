import { parse } from "@astrojs/compiler";
import type { Node, RootNode } from "@astrojs/compiler/types";
import type { ViteUserConfig } from "astro";

import { nodeToReact } from "./ast-to-react";
import { parseFrontmatter } from "./parse-frontmatter";
import type { ArgTypeDef, ScriptInfo, WalkContext } from "./types";

export const viteFinal = async (config: ViteUserConfig) => {
  config.plugins = config.plugins ?? [];
  config.plugins.push(astroStoryPlugin());

  return config;
};

function astroStoryPlugin() {
  return {
    enforce: "pre" as const,
    name: "storybook-astro-transform",

    async transform(code: string, id: string) {
      if (!id.endsWith(".astro")) return null;

      const { ast } = await parse(code, { position: false });
      const result = generateModule(ast, id);
      return { code: result, map: null };
    },
  };
}

function buildScriptEffect(scripts: ScriptInfo[]): string {
  const scriptBlocks = scripts.map((s, i) => {
    const varDecls = s.defineVars
      ? `Object.entries(${s.defineVars}).map(([k, v]) => "const " + k + " = " + JSON.stringify(v) + ";").join("\\n") + "\\n" + `
      : "";
    return [
      `    const s${i} = document.createElement("script");`,
      `    s${i}.textContent = ${varDecls}${JSON.stringify(s.content)};`,
      `    document.body.appendChild(s${i});`,
    ].join("\n");
  });

  const cleanup = scripts.map((_, i) => `s${i}.remove()`).join("; ");

  return [
    `  React.useEffect(() => {`,
    ...scriptBlocks,
    `    return () => { ${cleanup}; };`,
    `  }, []);`,
  ].join("\n");
}

function createMarkup(
  argTypes: Record<string, ArgTypeDef>,
  componentName: string,
  imports: string[],
  returnExpr: string,
  scripts: ScriptInfo[],
) {
  const effectBlock = scripts.length > 0 ? buildScriptEffect(scripts) : "";

  return [
    `import React from 'react';`,
    ...imports,
    "",
    `const AstroComponent = (props) => {`,
    effectBlock,
    `  return ${returnExpr};`,
    `};`,
    "",
    `AstroComponent.displayName = ${JSON.stringify(componentName)};`,
    `AstroComponent.__isAstroComponent = true;`,
    `AstroComponent.__argTypes = ${JSON.stringify(argTypes)};`,
    "",
    `export default AstroComponent;`,
  ].join("\n");
}

function generateModule(ast: RootNode, filePath: string): string {
  const componentName = getComponentName(filePath);
  const FRONTMATTER = "frontmatter";

  const fmNode = ast.children.find(n => n.type === FRONTMATTER);
  const fm =
    fmNode && fmNode.type === FRONTMATTER
      ? parseFrontmatter(fmNode.value)
      : { argTypes: {}, imports: [] };

  const ctx: WalkContext = { needsClsx: false, slotNames: [], styles: [], scripts: [] };
  const templateNodes = ast.children.filter(n => n.type !== FRONTMATTER);
  const bodyExprs = templateNodes
    .map(n => nodeToReact(n, ctx))
    .filter(s => s !== "");

  for (const name of ctx.slotNames) {
    fm.argTypes[`slot:${name}`] = { control: { type: "text" } };
  }
  if (hasDefaultSlot(ast.children)) {
    fm.argTypes["children"] = { control: { type: "text" } };
  }

  const styleExprs = ctx.styles.map(
    css => `React.createElement("style", null, ${JSON.stringify(css)})`,
  );

  const allExprs = [...styleExprs, ...bodyExprs];
  const returnExpr = buildReturnExpr(allExprs);

  if (ctx.needsClsx) {
    fm.imports.push(`import { clsx } from 'clsx';`);
  }

  return createMarkup(fm.argTypes, componentName, fm.imports, returnExpr, ctx.scripts);
}

function buildReturnExpr(exprs: string[]): string {
  if (exprs.length === 0) {
    return "null";
  }

  if (exprs.length === 1) {
    return exprs[0];
  }

  return `React.createElement(React.Fragment, null, ${exprs.join(", ")})`;
}

function hasDefaultSlot(nodes: Node[]): boolean {
  for (const n of nodes) {
    if (
      n.type === "element" &&
      n.name === "slot" &&
      !n.attributes.some(a => a.name === "name")
    ) {
      return true;
    }
    if ("children" in n && n.children) {
      if (hasDefaultSlot(n.children)) return true;
    }
  }
  return false;
}

function getComponentName(filePath: string): string {
  const parts = filePath.split(/[/\\]/);
  const fileName = parts[parts.length - 1];
  return fileName.replace(/\.astro$/, "");
}
