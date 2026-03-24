# storybook-addon-astro

Render Astro components in Storybook. Transforms `.astro` files into React components at build time so they can be previewed with full Storybook controls.

## Features

- Automatic `Props` interface parsing into Storybook controls (text, number, boolean, select)
- Named and default slot support
- Scoped styles
- Script execution with `define:vars`
- Nested Astro component rendering
- HTML-to-React attribute mapping

## Install

```sh
npm install storybook-addon-astro
```

## Setup

Add the addon to your `.storybook/main.ts`:

```ts
export default {
  addons: ["storybook-addon-astro"],
  framework: "@storybook/react-vite",
};
```

## Writing stories

Write stories for your Astro components just like you would for React:

```ts
import type { Meta, StoryObj } from "@storybook/react";
import Badge from "./Badge.astro";

const meta: Meta = {
  component: Badge,
};

export default meta;
type Story = StoryObj;

export const Default: Story = {
  args: {
    label: "New",
    variant: "info",
  },
};
```

Props defined in the `interface Props` block in your component's frontmatter are automatically mapped to Storybook controls:

- `string` → text input
- `number` → number input
- `boolean` → toggle
- String unions (`'a' | 'b'`) → select dropdown
- Arrays and objects → JSON editor

## How it works

A Vite plugin intercepts `.astro` file imports during Storybook's build and:

1. Parses the Astro component using `@astrojs/compiler`
2. Extracts frontmatter (imports, `Props` interface)
3. Converts the Astro AST to `React.createElement` calls
4. Exports a React component with Storybook-compatible arg types

## Requirements

- Storybook 10+
- `@storybook/react-vite` framework

## License

MIT

(readme generated with Claude Code)