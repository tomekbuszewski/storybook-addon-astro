import type { ArgTypeDef, FrontmatterResult } from "./types";

export function parseFrontmatter(value: string): FrontmatterResult {
  const lines = value.split("\n");
  const imports: string[] = [];
  const argTypes: Record<string, ArgTypeDef> = {};

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("import ") && !trimmed.startsWith("import type ")) {
      imports.push(trimmed);
    }
  }

  const propsMatch = value.match(/interface\s+Props\s*\{([\s\S]*?)}/);
  if (propsMatch) {
    const body = propsMatch[1];
    for (const [, name, optional, typeStr] of body.matchAll(
      /(\w+)(\?)?\s*:\s*([^;]+)/g,
    )) {
      const argType = parseTypeToArgType(typeStr.trim());

      if (optional) {
        argType.optional = true;
      }

      argTypes[name] = argType;
    }
  }

  return { argTypes, imports };
}

function parseTypeToArgType(type: string): ArgTypeDef {
  const unionMatch = type.match(/^'[^']+'\s*(\|\s*'[^']+')+$/);

  if (unionMatch) {
    const options = type.split("|").map(s => s.trim().replace(/^'|'$/g, ""));
    return { control: { type: "select" }, options };
  }

  if (type.endsWith("[]") || type.startsWith("Array<")) {
    return { control: { type: "object" } };
  }

  switch (type) {
    case "string":
      return { control: { type: "text" } };
    case "number":
      return { control: { type: "number" } };
    case "boolean":
      return { control: { type: "boolean" } };
    default:
      return { control: { type: "object" } };
  }
}
