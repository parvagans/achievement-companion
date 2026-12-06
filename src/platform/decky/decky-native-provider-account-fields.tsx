import { ButtonItem, Field } from "@decky/ui";
import type { ComponentProps, ReactNode } from "react";
import { DeckyCredentialTextField, getDeckyCredentialTextFieldMaskStyle } from "./decky-credential-text-field";
import { nativeSteamText as t, type NativeSteamMessage } from "./native-localization";

const credentialFailureMessages: Readonly<Record<string, NativeSteamMessage>> = {
  authentication: "qamAccountRejected", account: "qamSteamIdInvalid", privacy: "qamAccountPrivacy",
  "rate-limited": "qamRateLimited", temporary: "qamProviderUnavailable", server: "qamProviderUnavailable",
};

export function getDeckyNativeAccountSaveMessage(saved: boolean, failureKind?: string): string {
  if (saved) return t("qamProviderSaved");
  return t(credentialFailureMessages[failureKind ?? ""] ?? "qamSaveProviderFailed");
}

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
    <ButtonItem layout="below" disabled={saving} onClick={onSave}>{saving ? t("qamSaving") : saveLabel}</ButtonItem>
    <Field {...{ role: "status" }} label={statusLabel} description={status} />
  </>;
}
