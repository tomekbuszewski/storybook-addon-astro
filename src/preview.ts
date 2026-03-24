import type { ProjectAnnotations, Renderer } from "storybook/internal/types";

const preview: ProjectAnnotations<Renderer> = {
  argTypesEnhancers: [
    context => {
      const component = context.component;

      if (component?.__isAstroComponent && component.__argTypes) {
        return { ...context.argTypes, ...component.__argTypes };
      }

      return context.argTypes;
    },
  ],
};

export default preview;
