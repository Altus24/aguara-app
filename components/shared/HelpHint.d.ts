import type { ElementType, ReactNode } from "react";

export type HelpHintProps = {
  text?: ReactNode;
  children?: ReactNode;
  label?: string;
  className?: string;
};

export type TitleWithHelpProps = {
  as?: ElementType;
  title?: ReactNode;
  help?: ReactNode;
  className?: string;
  titleClassName?: string;
  children?: ReactNode;
};

declare const HelpHint: (props: HelpHintProps) => ReactNode;

export function TitleWithHelp(props: TitleWithHelpProps): ReactNode;

export default HelpHint;
