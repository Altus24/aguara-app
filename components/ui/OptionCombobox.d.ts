import type { FocusEvent, ReactNode, RefAttributes } from "react";

export type OptionComboboxOption =
  | string
  | {
      value?: string | number | null;
      label?: string | number | null;
      disabled?: boolean;
    };

export type OptionComboboxChangeEvent = {
  target: { value: string; name?: string };
  currentTarget: { value: string; name?: string };
};

export type OptionComboboxProps = {
  id?: string;
  name?: string;
  value?: string | number | null;
  defaultValue?: string | number | null;
  onChange?: (event: OptionComboboxChangeEvent) => void;
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
  options?: OptionComboboxOption[];
  children?: ReactNode;
  className?: string;
  fieldClass?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  allowClear?: boolean;
  clearLabel?: string;
  emptyLabel?: string;
  "aria-label"?: string;
};

declare const OptionCombobox: (
  props: OptionComboboxProps & RefAttributes<HTMLInputElement>,
) => ReactNode;

export default OptionCombobox;
