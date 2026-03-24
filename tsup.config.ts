import { defineConfig, type Options } from "tsup";

const common: Options = {
  external: ["react", "react-dom", "storybook", "@storybook/icons"],
  format: ["esm"],
  splitting: true,
};

export default defineConfig([
  {
    ...common,
    dts: true,
    entry: ["src/preview.ts", "src/index.ts"],
    platform: "browser",
    target: "esnext",
  },
  {
    ...common,
    entry: ["src/preset.ts"],
    platform: "node",
    target: "node20.19",
  },
]);
