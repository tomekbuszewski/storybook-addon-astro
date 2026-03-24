import React from "react";

import { render, screen } from "@testing-library/react";

import type {
  AttributeNode,
  ComponentNode,
  CustomElementNode,
  ElementNode,
  ExpressionNode,
  FragmentNode,
  TextNode,
} from "@astrojs/compiler/types";
import { describe, expect, it } from "vitest";

import { nodeToReact } from "./ast-to-react";
import type { WalkContext } from "./types";

function makeCtx(): WalkContext {
  return { scripts: [], slotNames: [], styles: [] };
}

function attr(
  name: string,
  value: string,
  kind: AttributeNode["kind"] = "quoted",
): AttributeNode {
  return { kind, name, type: "attribute", value } as AttributeNode;
}

function evalAndRender(code: string, props: Record<string, unknown> = {}) {
  const fn = new Function("React", "props", `return ${code}`);
  const element = fn(React, props);
  return render(element);
}

describe("text nodes", () => {
  it("renders a text node as a JSON string", () => {
    const node: TextNode = {
      position: undefined,
      type: "text",
      value: "Hello world",
    };
    expect(nodeToReact(node, makeCtx())).toBe('"Hello world"');
  });

  it("returns empty string for whitespace-only text", () => {
    const node: TextNode = {
      position: undefined,
      type: "text",
      value: "   \n  ",
    };
    expect(nodeToReact(node, makeCtx())).toBe("");
  });

  it("escapes special characters in text", () => {
    const node: TextNode = {
      position: undefined,
      type: "text",
      value: 'He said "hi"',
    };
    const result = nodeToReact(node, makeCtx());
    expect(result).toBe('"He said \\"hi\\""');
  });
});

describe("element nodes", () => {
  it("renders a simple div", () => {
    const node: ElementNode = {
      attributes: [],
      children: [],
      name: "div",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe('React.createElement("div", null)');
  });

  it("renders element with quoted attribute", () => {
    const node: ElementNode = {
      attributes: [attr("id", "main")],
      children: [],
      name: "div",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe('React.createElement("div", {"id": "main"})');
  });

  it("renders element with children", () => {
    const child: TextNode = {
      position: undefined,
      type: "text",
      value: "hello",
    };
    const node: ElementNode = {
      attributes: [],
      children: [child],
      name: "p",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe('React.createElement("p", null, "hello")');
  });

  it("maps class to className", () => {
    const node: ElementNode = {
      attributes: [attr("class", "container")],
      children: [],
      name: "div",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toContain('"className": "container"');
  });

  it("maps for to htmlFor", () => {
    const node: ElementNode = {
      attributes: [attr("for", "email")],
      children: [],
      name: "label",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toContain('"htmlFor": "email"');
  });

  it("renders empty attribute as boolean true", () => {
    const node: ElementNode = {
      attributes: [attr("disabled", "", "empty")],
      children: [],
      name: "input",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toContain('"disabled": true');
  });

  it("renders expression attribute with Astro.props rewriting", () => {
    const node: ElementNode = {
      attributes: [attr("id", "Astro.props.myId", "expression")],
      children: [],
      name: "div",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toContain('"id": props.myId');
  });

  it("renders spread attribute", () => {
    const node: ElementNode = {
      attributes: [attr("", "Astro.props.rest", "spread")],
      children: [],
      name: "div",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toContain("...props.rest");
  });

  it("renders shorthand attribute", () => {
    const node: ElementNode = {
      attributes: [attr("title", "title", "shorthand")],
      children: [],
      name: "div",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toContain('"title": title');
  });

  it("renders template-literal attribute", () => {
    const node: ElementNode = {
      attributes: [
        attr("class", "text-${Astro.props.size}", "template-literal"),
      ],
      children: [],
      name: "div",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toContain('"className": `text-${props.size}`');
  });
});

describe("slot handling", () => {
  it("renders default slot as props.children", () => {
    const node: ElementNode = {
      attributes: [],
      children: [],
      name: "slot",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe("props.children");
  });

  it("renders named slot and tracks slot name", () => {
    const ctx = makeCtx();
    const node: ElementNode = {
      attributes: [attr("name", "header")],
      children: [],
      name: "slot",
      type: "element",
    };

    const result = nodeToReact(node, ctx);
    expect(result).toBe('props["slot:header"]');
    expect(ctx.slotNames).toContain("header");
  });
});

describe("style and script extraction", () => {
  it("extracts style content to context and returns empty", () => {
    const ctx = makeCtx();
    const node: ElementNode = {
      attributes: [],
      children: [
        {
          position: undefined,
          type: "text",
          value: ".foo { color: red; }",
        },
      ],
      name: "style",
      type: "element",
    };

    const result = nodeToReact(node, ctx);
    expect(result).toBe("");
    expect(ctx.styles).toEqual([".foo { color: red; }"]);
  });

  it("extracts script content to context and returns empty", () => {
    const ctx = makeCtx();
    const node: ElementNode = {
      attributes: [],
      children: [
        {
          position: undefined,
          type: "text",
          value: "console.log('hi')",
        },
      ],
      name: "script",
      type: "element",
    };

    const result = nodeToReact(node, ctx);
    expect(result).toBe("");
    expect(ctx.scripts).toEqual([{ content: "console.log('hi')" }]);
  });

  it("extracts script with define:vars", () => {
    const ctx = makeCtx();
    const node: ElementNode = {
      attributes: [
        attr("define:vars", "{ color: Astro.props.color }", "expression"),
      ],
      children: [
        {
          position: undefined,
          type: "text",
          value: "el.style.color = color;",
        },
      ],
      name: "script",
      type: "element",
    };

    const result = nodeToReact(node, ctx);
    expect(result).toBe("");
    expect(ctx.scripts).toEqual([
      {
        content: "el.style.color = color;",
        defineVars: "{ color: props.color }",
      },
    ]);
  });
});

describe("set:html directive", () => {
  it("renders element with set:html as dangerouslySetInnerHTML", () => {
    const node: ElementNode = {
      attributes: [attr("set:html", "Astro.props.content", "expression")],
      children: [],
      name: "div",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toContain("dangerouslySetInnerHTML");
    expect(result).toContain("props.content");
    expect(result).toBe(
      'React.createElement("div", {"dangerouslySetInnerHTML": { __html: props.content }})',
    );
  });

  it("filters out set: directives from attrs but keeps others", () => {
    const node: ElementNode = {
      attributes: [
        attr("class", "wrapper"),
        attr("set:html", "Astro.props.html", "expression"),
      ],
      children: [],
      name: "div",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toContain('"className": "wrapper"');
    expect(result).toContain("dangerouslySetInnerHTML");
    expect(result).not.toContain("set:html");
  });

  it("renders fragment with set:html using a span wrapper", () => {
    const node: FragmentNode = {
      attributes: [attr("set:html", '"<b>bold</b>"')],
      children: [],
      name: "",
      type: "fragment",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toContain('React.createElement("span"');
    expect(result).toContain("dangerouslySetInnerHTML");
  });
});

describe("component nodes", () => {
  it("renders component reference (unquoted name)", () => {
    const node: ComponentNode = {
      attributes: [],
      children: [],
      name: "MyCard",
      type: "component",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe("React.createElement(MyCard, null)");
  });

  it("renders component with attributes and children", () => {
    const child: TextNode = {
      position: undefined,
      type: "text",
      value: "content",
    };
    const node: ComponentNode = {
      attributes: [attr("variant", "primary")],
      children: [child],
      name: "Button",
      type: "component",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe(
      'React.createElement(Button, {"variant": "primary"}, "content")',
    );
  });
});

describe("custom element nodes", () => {
  it("renders custom element with quoted name", () => {
    const node: CustomElementNode = {
      attributes: [],
      children: [],
      name: "my-widget",
      type: "custom-element",
    } as unknown as CustomElementNode;

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe('React.createElement("my-widget", null)');
  });

  it("renders custom element with attributes and children", () => {
    const child: TextNode = {
      position: undefined,
      type: "text",
      value: "inside",
    };
    const node: CustomElementNode = {
      attributes: [attr("data-theme", "dark")],
      children: [child],
      name: "my-card",
      type: "custom-element",
    } as unknown as CustomElementNode;

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe(
      'React.createElement("my-card", {"data-theme": "dark"}, "inside")',
    );
  });
});

describe("fragment nodes", () => {
  it("renders fragment with children", () => {
    const child: TextNode = {
      position: undefined,
      type: "text",
      value: "hi",
    };
    const node: FragmentNode = {
      attributes: [],
      children: [child],
      name: "",
      type: "fragment",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe('React.createElement(React.Fragment, null, "hi")');
  });

  it("renders empty fragment", () => {
    const node: FragmentNode = {
      attributes: [],
      children: [],
      name: "",
      type: "fragment",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe("React.createElement(React.Fragment, null)");
  });
});

describe("expression nodes", () => {
  it("renders expression with Astro.props rewriting", () => {
    const node: ExpressionNode = {
      children: [
        {
          position: undefined,
          type: "text",
          value: "Astro.props.title",
        },
      ],
      type: "expression",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe("props.title");
  });

  it("leaves non-Astro expressions unchanged", () => {
    const node: ExpressionNode = {
      children: [{ position: undefined, type: "text", value: "items.length" }],
      type: "expression",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe("items.length");
  });
});

describe("unknown node types", () => {
  it("returns empty string for unknown node type", () => {
    const node = { type: "comment" as const, value: "ignored" };
    expect(nodeToReact(node, makeCtx())).toBe("");
  });
});

describe("nested structures", () => {
  it("renders nested elements", () => {
    const innerText: TextNode = {
      position: undefined,
      type: "text",
      value: "click me",
    };
    const button: ElementNode = {
      attributes: [attr("class", "btn")],
      children: [innerText],
      name: "button",
      type: "element",
    };
    const wrapper: ElementNode = {
      attributes: [attr("class", "wrapper")],
      children: [button],
      name: "div",
      type: "element",
    };

    const result = nodeToReact(wrapper, makeCtx());
    expect(result).toBe(
      'React.createElement("div", {"className": "wrapper"}, React.createElement("button", {"className": "btn"}, "click me"))',
    );
  });

  it("skips whitespace-only text children", () => {
    const ws: TextNode = {
      position: undefined,
      type: "text",
      value: "\n  ",
    };
    const child: TextNode = {
      position: undefined,
      type: "text",
      value: "real",
    };
    const node: ElementNode = {
      attributes: [],
      children: [ws, child],
      name: "div",
      type: "element",
    };

    const result = nodeToReact(node, makeCtx());
    expect(result).toBe('React.createElement("div", null, "real")');
  });
});

describe("integration: generated code renders correctly", () => {
  it("renders a simple div with text", () => {
    const child: TextNode = {
      position: undefined,
      type: "text",
      value: "Hello",
    };
    const node: ElementNode = {
      attributes: [attr("class", "greeting")],
      children: [child],
      name: "div",
      type: "element",
    };

    const code = nodeToReact(node, makeCtx());
    evalAndRender(code);

    const el = screen.getByText("Hello");
    expect(el).toBeInTheDocument();
    expect(el.tagName).toBe("DIV");
    expect(el).toHaveClass("greeting");
  });

  it("renders nested elements", () => {
    const text: TextNode = {
      position: undefined,
      type: "text",
      value: "Click",
    };
    const button: ElementNode = {
      attributes: [],
      children: [text],
      name: "button",
      type: "element",
    };
    const wrapper: ElementNode = {
      attributes: [attr("data-testid", "wrapper")],
      children: [button],
      name: "div",
      type: "element",
    };

    const code = nodeToReact(wrapper, makeCtx());
    evalAndRender(code);

    expect(screen.getByTestId("wrapper")).toBeInTheDocument();
    expect(screen.getByText("Click").tagName).toBe("BUTTON");
  });

  it("renders with props passed in", () => {
    const expr: ExpressionNode = {
      children: [
        {
          position: undefined,
          type: "text",
          value: "Astro.props.label",
        },
      ],
      type: "expression",
    };
    const node: ElementNode = {
      attributes: [],
      children: [expr],
      name: "span",
      type: "element",
    };

    const code = nodeToReact(node, makeCtx());
    evalAndRender(code, { label: "Dynamic!" });

    expect(screen.getByText("Dynamic!")).toBeInTheDocument();
  });

  it("renders set:html as innerHTML", () => {
    const node: ElementNode = {
      attributes: [
        attr("data-testid", "html-target"),
        attr("set:html", '"<strong>bold</strong>"', "expression"),
      ],
      children: [],
      name: "div",
      type: "element",
    };

    const code = nodeToReact(node, makeCtx());
    evalAndRender(code);

    const el = screen.getByTestId("html-target");
    expect(el.innerHTML).toBe("<strong>bold</strong>");
  });

  it("renders props.children via default slot", () => {
    const slot: ElementNode = {
      attributes: [],
      children: [],
      name: "slot",
      type: "element",
    };
    const wrapper: ElementNode = {
      attributes: [attr("data-testid", "slot-wrapper")],
      children: [slot],
      name: "div",
      type: "element",
    };

    const code = nodeToReact(wrapper, makeCtx());
    const childElement = React.createElement("em", null, "slotted!");
    evalAndRender(code, { children: childElement });

    const container = screen.getByTestId("slot-wrapper");
    expect(container.querySelector("em")).toBeInTheDocument();
    expect(screen.getByText("slotted!")).toBeInTheDocument();
  });
});
