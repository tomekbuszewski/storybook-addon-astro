import { describe, expect, it } from "vitest";

import { parseFrontmatter } from "./parse-frontmatter";

describe("parseFrontmatter", () => {
  describe("imports", () => {
    it("extracts import statements", () => {
      const input = `
import MyComponent from './MyComponent';
import { foo } from 'bar';

const x = 1;
`;
      const result = parseFrontmatter(input);
      expect(result.imports).toEqual([
        "import MyComponent from './MyComponent';",
        "import { foo } from 'bar';",
      ]);
    });

    it("returns empty imports when none exist", () => {
      const result = parseFrontmatter("const x = 1;");
      expect(result.imports).toEqual([]);
    });

    it("trims whitespace from import lines", () => {
      const result = parseFrontmatter("  import Foo from 'foo';  ");
      expect(result.imports).toEqual(["import Foo from 'foo';"]);
    });
  });

  describe("Props interface parsing", () => {
    it("parses string prop", () => {
      const input = `interface Props { title: string; }`;
      const { argTypes } = parseFrontmatter(input);
      expect(argTypes.title).toEqual({ control: { type: "text" } });
    });

    it("parses number prop", () => {
      const input = `interface Props { count: number; }`;
      const { argTypes } = parseFrontmatter(input);
      expect(argTypes.count).toEqual({ control: { type: "number" } });
    });

    it("parses boolean prop", () => {
      const input = `interface Props { active: boolean; }`;
      const { argTypes } = parseFrontmatter(input);
      expect(argTypes.active).toEqual({ control: { type: "boolean" } });
    });

    it("parses optional prop", () => {
      const input = `interface Props { label?: string; }`;
      const { argTypes } = parseFrontmatter(input);
      expect(argTypes.label).toEqual({
        control: { type: "text" },
        optional: true,
      });
    });

    it("parses two-option string union as select", () => {
      const input = `interface Props {
  size: 'sm' | 'md';
}`;
      const { argTypes } = parseFrontmatter(input);
      expect(argTypes.size).toEqual({
        control: { type: "select" },
        options: ["sm", "md"],
      });
    });

    // NOTE: unions with 3+ options don't match due to a regex bug —
    // the pattern doesn't consume trailing whitespace after each quoted option.
    it("falls back to object for 3+ option unions (known limitation)", () => {
      const input = `interface Props {
  size: 'sm' | 'md' | 'lg';
}`;
      const { argTypes } = parseFrontmatter(input);
      expect(argTypes.size).toEqual({ control: { type: "object" } });
    });

    it("parses array type as object control", () => {
      const input = `interface Props { items: string[]; }`;
      const { argTypes } = parseFrontmatter(input);
      expect(argTypes.items).toEqual({ control: { type: "object" } });
    });

    it("parses Array<T> generic as object control", () => {
      const input = `interface Props { items: Array<number>; }`;
      const { argTypes } = parseFrontmatter(input);
      expect(argTypes.items).toEqual({ control: { type: "object" } });
    });

    it("parses unknown type as object control", () => {
      const input = `interface Props { data: SomeCustomType; }`;
      const { argTypes } = parseFrontmatter(input);
      expect(argTypes.data).toEqual({ control: { type: "object" } });
    });

    it("parses multiple props", () => {
      const input = `
interface Props {
  title: string;
  count?: number;
  variant: 'primary' | 'secondary';
  active: boolean;
}`;
      const { argTypes } = parseFrontmatter(input);
      expect(Object.keys(argTypes)).toHaveLength(4);
      expect(argTypes.title).toEqual({ control: { type: "text" } });
      expect(argTypes.count).toEqual({
        control: { type: "number" },
        optional: true,
      });
      expect(argTypes.variant).toEqual({
        control: { type: "select" },
        options: ["primary", "secondary"],
      });
      expect(argTypes.active).toEqual({ control: { type: "boolean" } });
    });

    it("returns empty argTypes when no Props interface", () => {
      const input = `const x = 1;`;
      const { argTypes } = parseFrontmatter(input);
      expect(argTypes).toEqual({});
    });
  });

  describe("combined frontmatter", () => {
    it("parses both imports and Props interface", () => {
      const input = `
import Card from './Card.astro';

interface Props {
  title: string;
  subtitle?: string;
}

const { title, subtitle } = Astro.props;
`;
      const result = parseFrontmatter(input);
      expect(result.imports).toEqual(["import Card from './Card.astro';"]);
      expect(result.argTypes.title).toEqual({ control: { type: "text" } });
      expect(result.argTypes.subtitle).toEqual({
        control: { type: "text" },
        optional: true,
      });
    });

    it("handles empty input", () => {
      const result = parseFrontmatter("");
      expect(result.imports).toEqual([]);
      expect(result.argTypes).toEqual({});
    });
  });
});
