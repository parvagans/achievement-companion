import { type CSSProperties, useEffect, useState } from "react";
import type { RetroAchievementsProviderConfig } from "../../../../providers/retroachievements";
import type { RetroAchievementsCredentialSaveResult } from "./connection";
import {
  DeckyCredentialTextField,
  getDeckyCredentialTextFieldMaskStyle,
} from "../../decky-credential-text-field";
import { DeckyNativeProviderAccountFields, getDeckyNativeAccountSaveMessage } from "../../decky-native-provider-account-fields";
import { nativeSteamText as t } from "../../native-localization";
import { DeckyCompactPillActionItem } from "../../decky-compact-pill-action-item";
import {
  RETROACHIEVEMENTS_CREDENTIAL_HELPER_COPY,
  getRetroAchievementsApiKeyInputDescriptor,
  getRetroAchievementsCredentialsFieldSpecs,
} from "./credentials-help";
import { raRecipes, raTheme } from "../../ra-theme";

export interface DeckyRetroAchievementsCredentialsFormProps {
  readonly config: RetroAchievementsProviderConfig | undefined;
  readonly statusLabel: string;
  readonly helperCopy?: string;
  readonly saveLabel: string;
  readonly clearLabel?: string;
  readonly native?: boolean;
  readonly onSave: (
    config: Omit<RetroAchievementsProviderConfig, "hasApiKey">,
    apiKeyDraft: string,
  ) => boolean | RetroAchievementsCredentialSaveResult | Promise<boolean | RetroAchievementsCredentialSaveResult>;
  readonly onClear?: () => boolean | Promise<boolean>;
}

function getCompactFormStyle(): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  };
}

function getCompactCardStyle(): CSSProperties {
  return {
    ...raRecipes.card("compact", true),
    display: "flex",
    flexDirection: "column",
    gap: 10,
  };
}

function getCredentialInputStyle(): CSSProperties {
  return {
    ...raRecipes.inputFrame,
    color: raTheme.color.textPrimary,
    padding: "10px 12px",
    boxSizing: "border-box",
  };
}

function getCompactCardHeaderStyle(): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    minWidth: 0,
  };
}

function getCompactCardLabelStyle(): CSSProperties {
  return {
    ...raRecipes.text("compact", "caption"),
    color: raTheme.color.textSecondary,
    fontWeight: raTheme.type.weight.strong,
    letterSpacing: "0.1em",
    lineHeight: 1.2,
    textTransform: "uppercase",
  };
}

function getCompactCardStatusStyle(isConnected: boolean): CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "2px 8px",
    borderRadius: 999,
    ...raRecipes.badge(isConnected ? "default" : "warning"),
    borderColor: isConnected ? raTheme.color.accent : raTheme.color.warning,
    background: isConnected ? raTheme.surface.selected : raTheme.surface.warning,
    color: isConnected ? raTheme.color.accent : raTheme.color.warning,
    fontSize: raTheme.type.compact.caption,
    fontWeight: raTheme.type.weight.strong,
    letterSpacing: "0.04em",
    lineHeight: 1.15,
    textTransform: "uppercase",
    whiteSpace: "nowrap",
  };
}

function getCompactCardTextStyle(): CSSProperties {
  return {
    ...raRecipes.text("compact", "body"),
    lineHeight: 1.45,
    whiteSpace: "pre-wrap",
  };
}

function getCompactFieldCardStyle(): CSSProperties {
  return {
    ...raRecipes.card("compact"),
    display: "flex",
    flexDirection: "column",
    gap: 8,
    padding: 14,
  };
}

function getCompactActionStackStyle(): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  };
}

function getCompactActionNoteStyle(): CSSProperties {
  return {
    ...raRecipes.text("compact", "metadata"),
    lineHeight: 1.35,
  };
}

function getStatusCopy(config: RetroAchievementsProviderConfig | undefined, native = false): string {
  if (native) return config !== undefined ? t("qamRaConnected", { username: config.username }) : t("qamRaSetup");
  return config !== undefined ? `Signed in as ${config.username}.` : "Set up your account.";
}

export function DeckyRetroAchievementsCredentialsForm({
  config,
  statusLabel,
  helperCopy,
  saveLabel,
  clearLabel,
  native = false,
  onSave,
  onClear,
}: DeckyRetroAchievementsCredentialsFormProps): JSX.Element {
  const fieldSpecs = getRetroAchievementsCredentialsFieldSpecs();
  const [username, setUsername] = useState(config?.username ?? "");
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [statusCopy, setStatusCopy] = useState(() => getStatusCopy(config, native));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setUsername(config?.username ?? "");
    setApiKeyDraft("");
    setStatusCopy(getStatusCopy(config, native));
  }, [config?.hasApiKey, config?.username, native]);

  async function handleSave(): Promise<void> {
    if (saving) return;
    const trimmedUsername = username.trim();
    const trimmedApiKeyDraft = apiKeyDraft.trim();

    if (trimmedUsername.length === 0) {
      setStatusCopy(native ? t("qamUsernameInput") : "Enter your username to continue.");
      return;
    }

    if (trimmedApiKeyDraft.length === 0 && config?.hasApiKey !== true) {
      setStatusCopy(native ? t("qamApiKeyInput") : "Enter your API key to continue.");
      return;
    }

    setSaving(true);
    try {
      const saveResult = await onSave(
        {
          username: trimmedUsername,
          ...(config?.recentAchievementsCount !== undefined
            ? { recentAchievementsCount: config.recentAchievementsCount }
            : {}),
          ...(config?.recentlyPlayedCount !== undefined
            ? { recentlyPlayedCount: config.recentlyPlayedCount }
            : {}),
        },
        apiKeyDraft,
      );
      const saved = typeof saveResult === "boolean" ? saveResult : saveResult.saved;
      if (native) {
        setStatusCopy(getDeckyNativeAccountSaveMessage(saved, typeof saveResult === "boolean" ? undefined : saveResult.connectionState.failureKind));
      } else {
        setStatusCopy(typeof saveResult === "boolean"
          ? saved ? "Provider settings saved." : "Unable to save provider settings right now."
          : saveResult.userMessage);
      }
    } catch {
      setStatusCopy(native ? t("qamSaveProviderFailed") : "Unable to save provider settings right now.");
    } finally {
      setSaving(false);
    }
  }

  async function handleClear(): Promise<void> {
    if (onClear === undefined) {
      return;
    }

    try {
      const cleared = await onClear();
      if (cleared) {
        setStatusCopy("Signed out.");
      } else {
        setStatusCopy("Unable to sign out right now.");
      }
    } catch {
      setStatusCopy("Unable to sign out right now.");
    }
  }

  const hasSavedApiKey = config?.hasApiKey === true;
  const apiKeyInputDescriptor = getRetroAchievementsApiKeyInputDescriptor(hasSavedApiKey);
  const usernameDescription = helperCopy ?? fieldSpecs.username.description;

  if (native) return <DeckyNativeProviderAccountFields
    accountField={{
      label: t("qamUsername"),
      description: t("qamUsernameHelp"),
      value: username,
      onChange: event => setUsername(event.currentTarget.value),
    }}
    apiKeyField={{
      ...apiKeyInputDescriptor,
      label: t("qamApiKey"),
      "aria-label": t("qamApiKey"),
      description: hasSavedApiKey ? t("qamApiKeyConfigured") : t("qamApiKeyEntry", { provider: "RetroAchievements" }),
      value: apiKeyDraft,
      onChange: event => setApiKeyDraft(event.currentTarget.value),
    }}
    statusLabel={statusLabel} status={statusCopy} saveLabel={saveLabel} saving={saving}
    onSave={() => { void handleSave(); }}
  />;

  return (
    <div style={getCompactFormStyle()}>
      <div style={getCompactCardStyle()}>
        <div style={getCompactCardHeaderStyle()}>
          <div style={getCompactCardLabelStyle()}>Setup help</div>
        </div>
        <div style={getCompactCardTextStyle()}>{helperCopy ?? RETROACHIEVEMENTS_CREDENTIAL_HELPER_COPY}</div>
      </div>

      <div style={getCompactCardStyle()}>
        <div style={getCompactCardHeaderStyle()}>
          <div style={getCompactCardLabelStyle()}>{statusLabel}</div>
          <div style={getCompactCardStatusStyle(hasSavedApiKey)}>
            {hasSavedApiKey ? "CONNECTED" : "SET UP"}
          </div>
        </div>
        <div style={getCompactCardTextStyle()}>{statusCopy}</div>
      </div>

      <div style={getCompactFieldCardStyle()}>
        <DeckyCredentialTextField
          focusOnMount={config === undefined}
          label={fieldSpecs.username.label}
          description={usernameDescription}
          value={username}
          style={getCredentialInputStyle()}
          onChange={(event) => {
            setUsername(event.currentTarget.value);
          }}
        />
      </div>

      <div style={getCompactFieldCardStyle()}>
        <DeckyCredentialTextField
          label={fieldSpecs.apiKey.label}
          description={apiKeyInputDescriptor.description}
          value={apiKeyDraft}
          aria-label={apiKeyInputDescriptor.ariaLabel}
          autoCapitalize={apiKeyInputDescriptor.autoCapitalize}
          autoComplete={apiKeyInputDescriptor.autoComplete}
          autoCorrect={apiKeyInputDescriptor.autoCorrect}
          inputMode={apiKeyInputDescriptor.inputMode}
          spellCheck={apiKeyInputDescriptor.spellCheck}
          bIsPassword={apiKeyInputDescriptor.bIsPassword}
          style={{ ...getCredentialInputStyle(), ...getDeckyCredentialTextFieldMaskStyle() }}
          onChange={(event) => {
            setApiKeyDraft(event.currentTarget.value);
          }}
        />
      </div>

      <div style={getCompactActionStackStyle()}>
        <DeckyCompactPillActionItem
          stretch
          emphasis="primary"
          label={saveLabel}
          onClick={() => {
            void handleSave();
          }}
        />

        {onClear !== undefined && config !== undefined ? (
          <DeckyCompactPillActionItem
            stretch
            label={clearLabel ?? "Clear credentials"}
            onClick={() => {
              void handleClear();
            }}
          />
        ) : null}

        <div style={getCompactActionNoteStyle()}>
          Leave the API key blank to keep your saved key.
        </div>
      </div>
    </div>
  );
}
