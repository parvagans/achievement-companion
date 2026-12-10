import { DropdownItem } from "@decky/ui";

/** Steam owns the provider settings menu, including focus and dismissal. */
export function DeckySettingsDropdown<T extends string | number>({
  label, description, value, options, formatOption = String, disabled = false, onChange,
}: {
  readonly label: string;
  readonly description?: string;
  readonly value: T;
  readonly options: readonly T[];
  readonly formatOption?: (option: T) => string;
  readonly disabled?: boolean;
  readonly onChange: (value: T) => void;
}): JSX.Element {
  return <DropdownItem label={label} {...(description === undefined ? {} : { description })}
    selectedOption={value} disabled={disabled} menuLabel={label}
    rgOptions={options.map((option) => ({ data: option, label: formatOption(option) }))}
    onChange={({ data }) => {
      const option = options.find((candidate) => candidate === data);
      if (option !== undefined) onChange(option);
    }}
  />;
}
