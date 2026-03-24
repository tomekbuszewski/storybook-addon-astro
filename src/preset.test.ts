import { describe, expect, it, vi } from "vitest";

import { viteFinal } from "./preset";

vi.mock("@astrojs/compiler", () => ({
  parse: vi.fn(),
}));

describe("viteFinal", () => {
  it("returns the config object", async () => {
    const config = { plugins: [] };
    const result = await viteFinal(config);
    expect(result).toBe(config);
  });

  it("adds the astro transform plugin", async () => {
    const config = { plugins: [] };
    await viteFinal(config);
    expect(config.plugins).toHaveLength(1);
  });

  it("initializes plugins array when undefined", async () => {
    const config = {} as { plugins?: Plugin[] };
    await viteFinal(config);
    expect(config.plugins).toBeDefined();
    expect(config.plugins?.length).toBe(1);
  });

  it("preserves existing plugins", async () => {
    const existingPlugin = { name: "existing" };
    const config = { plugins: [existingPlugin] };
    await viteFinal(config);
    expect(config.plugins).toHaveLength(2);
    expect(config.plugins[0]).toBe(existingPlugin);
  });

  describe("astroStoryPlugin", () => {
    function getPlugin(config: { plugins: unknown[] }) {
      return config.plugins.find(
        (p: unknown) =>
          typeof p === "object" &&
          p !== null &&
          "name" in p &&
          (p as { name: string }).name === "storybook-astro-transform",
      ) as {
        enforce: string;
        name: string;
        transform: (code: string, id: string) => Promise<unknown>;
      };
    }

    it("has correct name and enforce", async () => {
      const config = { plugins: [] };
      await viteFinal(config);
      const plugin = getPlugin(config);
      expect(plugin.name).toBe("storybook-astro-transform");
      expect(plugin.enforce).toBe("pre");
    });

    it("skips non-.astro files", async () => {
      const config = { plugins: [] };
      await viteFinal(config);
      const plugin = getPlugin(config);
      const result = await plugin.transform("code", "file.tsx");
      expect(result).toBeNull();
    });

    it("transforms .astro files", async () => {
      const { parse } = await import("@astrojs/compiler");
      vi.mocked(parse).mockResolvedValue({
        ast: {
          children: [
            {
              attributes: [],
              children: [{ position: undefined, type: "text", value: "hello" }],
              name: "div",
              type: "element",
            },
          ],
          type: "root",
        },
        diagnostics: [],
      } as never);

      const config = { plugins: [] };
      await viteFinal(config);
      const plugin = getPlugin(config);
      const result = (await plugin.transform(
        "<div>hello</div>",
        "/src/components/Card.astro",
      )) as { code: string; map: null };

      expect(result).not.toBeNull();
      expect(result.map).toBeNull();
      expect(result.code).toContain("import React from 'react'");
      expect(result.code).toContain("AstroComponent");
      expect(result.code).toContain("export default AstroComponent");
      expect(result.code).toContain('"Card"');
    });

    it("generates correct component name from file path", async () => {
      const { parse } = await import("@astrojs/compiler");
      vi.mocked(parse).mockResolvedValue({
        ast: {
          children: [],
          type: "root",
        },
        diagnostics: [],
      } as never);

      const config = { plugins: [] };
      await viteFinal(config);
      const plugin = getPlugin(config);
      const result = (await plugin.transform(
        "",
        "/src/components/MyButton.astro",
      )) as { code: string };

      expect(result.code).toContain('"MyButton"');
    });

    it("handles frontmatter with imports and Props", async () => {
      const { parse } = await import("@astrojs/compiler");
      vi.mocked(parse).mockResolvedValue({
        ast: {
          children: [
            {
              type: "frontmatter",
              value: `import Icon from './Icon';\ninterface Props { label: string; }`,
            },
            {
              attributes: [],
              children: [],
              name: "button",
              type: "element",
            },
          ],
          type: "root",
        },
        diagnostics: [],
      } as never);

      const config = { plugins: [] };
      await viteFinal(config);
      const plugin = getPlugin(config);
      const result = (await plugin.transform("", "/src/Button.astro")) as {
        code: string;
      };

      expect(result.code).toContain("import Icon from './Icon';");
      expect(result.code).toContain("__argTypes");
      expect(result.code).toContain('"label"');
    });

    it("adds children argType when default slot exists", async () => {
      const { parse } = await import("@astrojs/compiler");
      vi.mocked(parse).mockResolvedValue({
        ast: {
          children: [
            {
              attributes: [],
              children: [
                {
                  attributes: [],
                  children: [],
                  name: "slot",
                  type: "element",
                },
              ],
              name: "div",
              type: "element",
            },
          ],
          type: "root",
        },
        diagnostics: [],
      } as never);

      const config = { plugins: [] };
      await viteFinal(config);
      const plugin = getPlugin(config);
      const result = (await plugin.transform("", "/src/Wrapper.astro")) as {
        code: string;
      };

      expect(result.code).toContain('"children"');
    });

    it("adds named slot argTypes", async () => {
      const { parse } = await import("@astrojs/compiler");
      vi.mocked(parse).mockResolvedValue({
        ast: {
          children: [
            {
              attributes: [],
              children: [
                {
                  attributes: [
                    {
                      kind: "quoted",
                      name: "name",
                      type: "attribute",
                      value: "header",
                    },
                  ],
                  children: [],
                  name: "slot",
                  type: "element",
                },
              ],
              name: "div",
              type: "element",
            },
          ],
          type: "root",
        },
        diagnostics: [],
      } as never);

      const config = { plugins: [] };
      await viteFinal(config);
      const plugin = getPlugin(config);
      const result = (await plugin.transform("", "/src/Layout.astro")) as {
        code: string;
      };

      expect(result.code).toContain('"slot:header"');
    });

    it("handles styles by inlining style elements", async () => {
      const { parse } = await import("@astrojs/compiler");
      vi.mocked(parse).mockResolvedValue({
        ast: {
          children: [
            {
              attributes: [],
              children: [{ type: "text", value: ".card { padding: 1rem; }" }],
              name: "style",
              type: "element",
            },
            {
              attributes: [],
              children: [],
              name: "div",
              type: "element",
            },
          ],
          type: "root",
        },
        diagnostics: [],
      } as never);

      const config = { plugins: [] };
      await viteFinal(config);
      const plugin = getPlugin(config);
      const result = (await plugin.transform("", "/src/Card.astro")) as {
        code: string;
      };

      expect(result.code).toContain(".card { padding: 1rem; }");
      expect(result.code).toContain('"style"');
    });

    it("handles scripts with useEffect", async () => {
      const { parse } = await import("@astrojs/compiler");
      vi.mocked(parse).mockResolvedValue({
        ast: {
          children: [
            {
              attributes: [],
              children: [{ type: "text", value: "console.log('init')" }],
              name: "script",
              type: "element",
            },
            {
              attributes: [],
              children: [],
              name: "div",
              type: "element",
            },
          ],
          type: "root",
        },
        diagnostics: [],
      } as never);

      const config = { plugins: [] };
      await viteFinal(config);
      const plugin = getPlugin(config);
      const result = (await plugin.transform("", "/src/Widget.astro")) as {
        code: string;
      };

      expect(result.code).toContain("useEffect");
      expect(result.code).toContain("console.log('init')");
      expect(result.code).toContain("remove()");
    });

    it("returns null for empty template", async () => {
      const { parse } = await import("@astrojs/compiler");
      vi.mocked(parse).mockResolvedValue({
        ast: {
          children: [],
          type: "root",
        },
        diagnostics: [],
      } as never);

      const config = { plugins: [] };
      await viteFinal(config);
      const plugin = getPlugin(config);
      const result = (await plugin.transform("", "/src/Empty.astro")) as {
        code: string;
      };

      expect(result.code).toContain("return null");
    });
  });
});
