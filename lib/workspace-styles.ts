import type { CSSProperties } from "react";
import * as tokens from "@cloudscape-design/design-tokens";

export const workspaceStyles = {
  "--canvas": tokens.colorBackgroundLayoutMain,
  "--surface": tokens.colorBackgroundContainerContent,
  "--divider": tokens.colorBorderDividerDefault,
  "--secondary": tokens.colorTextBodySecondary,
  "--focus": tokens.colorBorderItemFocused,
  "--mono": tokens.fontFamilyMonospace,
  "--radius": tokens.borderRadiusContainer,
  "--shadow": tokens.shadowCard,
  color: tokens.colorTextBodyDefault,
  fontSize: tokens.fontSizeBodyM,
  lineHeight: tokens.lineHeightBodyM,
} as CSSProperties;
