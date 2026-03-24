export interface ArgTypeDef {
  control: { type: string };
  optional?: boolean;
  options?: string[];
}

export interface FrontmatterResult {
  argTypes: Record<string, ArgTypeDef>;
  imports: string[];
}

export interface ScriptInfo {
  content: string;
  defineVars?: string;
}

export interface WalkContext {
  needsClsx: boolean;
  scripts: ScriptInfo[];
  slotNames: string[];
  styles: string[];
}
