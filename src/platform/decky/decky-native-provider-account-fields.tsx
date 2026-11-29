import { ButtonItem, Field } from "@decky/ui";
import type { ComponentProps, ReactNode } from "react";
import { DeckyCredentialTextField, getDeckyCredentialTextFieldMaskStyle } from "./decky-credential-text-field";

interface DeckyNativeProviderAccountFieldsProps {
  readonly accountField: ComponentProps<typeof DeckyCredentialTextField>;
  readonly apiKeyField: ComponentProps<typeof DeckyCredentialTextField>;
  readonly statusLabel: string;
  readonly status: string;
  readonly saveLabel: string;
  readonly saving: boolean;
  readonly onSave: () => void;
  readonly children?: ReactNode;
}

export function DeckyNativeProviderAccountFields({
  accountField, apiKeyField, statusLabel, status, saveLabel, saving, onSave, children,
}: DeckyNativeProviderAccountFieldsProps): JSX.Element {
  return <>
    <DeckyCredentialTextField {...accountField} />
    <DeckyCredentialTextField {...apiKeyField} style={getDeckyCredentialTextFieldMaskStyle()} />
    {children}
    <ButtonItem layout="below" disabled={saving} onClick={onSave}>{saving ? "Saving…" : saveLabel}</ButtonItem>
    <Field {...{ role: "status" }} label={statusLabel} description={status} />
  </>;
}
