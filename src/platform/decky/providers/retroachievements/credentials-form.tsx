import { type CSSProperties, useEffect, useState } from "react";
import { Focusable, PanelSectionRow, type GamepadEvent } from "@decky/ui";
import type { RetroAchievementsProviderConfig } from "../../../../providers/retroachievements";
import type { RetroAchievementsCredentialSaveResult } from "./connection";
import {
  DeckyCredentialTextField,
  getDeckyCredentialTextFieldMaskStyle,
} from "../../decky-credential-text-field";
import { DeckyNativeProviderAccountFields, getDeckyNativeAccountSaveMessage } from "../../decky-native-provider-account-fields";
import { nativeSteamText as t } from "../../native-localization";
import { DeckyCompactPillActionItem } from "../../decky-compact-pill-action-item";
import { DeckyProviderSettingsActionGroup } from "../../decky-provider-settings-action-row";
import { clearDeckyFullscreenOnScreenKeyboardOpen, markDeckyFullscreenOnScreenKeyboardOpen } from "../../decky-full-screen-footer-overlay";
import { getSettingsSaveButtonStyle } from "../../decky-settings-section";
import { markDeckyProviderSettingsWebReturn } from "../../decky-provider-settings-web-return";
import {
  RETROACHIEVEMENTS_CREDENTIAL_HELPER_COPY,
  RETROACHIEVEMENTS_LOGIN_URL,
  RETROACHIEVEMENTS_SETTINGS_URL,
  getRetroAchievementsApiKeyInputDescriptor,
  getRetroAchievementsCredentialsFieldSpecs,
} from "./credentials-help";
import { raRecipes, raTheme } from "../../ra-theme";
import { steamTheme } from "../../steam-theme";
import checkCircleIconUrl from "../../assets/check-circle.svg";
import lockIconUrl from "../../assets/unlocked-lock.svg";
import infoIconUrl from "../../assets/info.svg";

export interface DeckyRetroAchievementsCredentialsFormProps {
  readonly config: RetroAchievementsProviderConfig | undefined;
  readonly statusLabel: string;
  readonly helperCopy?: string;
  readonly saveLabel: string;
  readonly clearLabel?: string;
  readonly compactSurface?: boolean;
  readonly native?: boolean;
  readonly useSharedFullscreenFooter?: boolean;
  readonly onOpenExternalUrl?: (url: string) => void;
  readonly onGamepadDirection?: (event: GamepadEvent) => void;
  readonly onSave: (
    config: Omit<RetroAchievementsProviderConfig, "hasApiKey">,
    apiKeyDraft: string,
  ) => boolean | RetroAchievementsCredentialSaveResult | Promise<boolean | RetroAchievementsCredentialSaveResult>;
  readonly onClear?: () => boolean | Promise<boolean>;
}

function getFormStyle(): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  };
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

function getFullscreenInfoCardStyle(): CSSProperties {
  return {
    ...raRecipes.card("fullscreen", true),
    background: raTheme.surface.contentStat,
    display: "flex",
    flexDirection: "column",
    gap: raTheme.space.xs,
    padding: 12,
  };
}

function getFullscreenInfoLabelStyle(): CSSProperties {
  return { ...raRecipes.text("fullscreen", "title"), fontWeight: raTheme.type.weight.strong };
}

function getFullscreenInfoDescriptionStyle(): CSSProperties {
  return { ...raRecipes.text("fullscreen", "metadata"), whiteSpace: "pre-line", lineHeight: 1.4 };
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

function AccountCredentialStatusLabel({ label, configured }: { readonly label: string; readonly configured: boolean }): JSX.Element {
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
    <span>{label}</span>
    <img alt={configured ? "Configured" : "Not configured"} src={configured ? checkCircleIconUrl : lockIconUrl} style={{ width: 13, height: 13, objectFit: "contain", filter: configured ? steamTheme.iconFilter.success : steamTheme.iconFilter.danger }} />
  </span>;
}

function AccountHelpLink({ href, label, onOpenExternalUrl, onGamepadDirection }: {
  readonly href: string;
  readonly label: string;
  readonly onOpenExternalUrl?: ((url: string) => void) | undefined;
  readonly onGamepadDirection?: ((event: GamepadEvent) => void) | undefined;
}): JSX.Element {
  const ariaLabel = href === RETROACHIEVEMENTS_LOGIN_URL
    ? "Open RetroAchievements login"
    : "Open RetroAchievements applications settings to copy the API key";
  const openHelp = (): void => { if (onOpenExternalUrl === undefined) return; markDeckyProviderSettingsWebReturn("retroachievements"); onOpenExternalUrl(href); };
  return <Focusable className="ac-ra-settings-help-link" data-ra-settings-help-link="true" noFocusRing role="button" aria-label={ariaLabel} aria-disabled={onOpenExternalUrl === undefined} tabIndex={onOpenExternalUrl === undefined ? -1 : 0} onActivate={openHelp} onClick={openHelp} {...(onGamepadDirection !== undefined ? { onGamepadDirection } : {})} style={{ display: "inline", verticalAlign: "baseline", padding: "0 2px", margin: "0 -2px", borderRadius: 3, border: "none", background: "transparent", color: steamTheme.color.accent, fontSize: "inherit", fontWeight: steamTheme.type.weight.medium, lineHeight: "inherit", textDecoration: "underline", whiteSpace: "nowrap" }}>{label}</Focusable>;
}

function FullscreenAccountSetupInstructions({ onOpenExternalUrl, onGamepadDirection }: {
  readonly onOpenExternalUrl?: ((url: string) => void) | undefined;
  readonly onGamepadDirection?: ((event: GamepadEvent) => void) | undefined;
}): JSX.Element {
  return <ol style={{ margin: 0, paddingLeft: 22, color: steamTheme.color.textSecondary, fontSize: steamTheme.type.fullscreen.metadata, lineHeight: 1.4 }}>
    <li>Log in to <AccountHelpLink href={RETROACHIEVEMENTS_LOGIN_URL} label="RetroAchievements" onOpenExternalUrl={onOpenExternalUrl} onGamepadDirection={onGamepadDirection} />, then press B to return.</li>
    <li>Open <AccountHelpLink href={RETROACHIEVEMENTS_SETTINGS_URL} label="Applications settings" onOpenExternalUrl={onOpenExternalUrl} onGamepadDirection={onGamepadDirection} />, copy your API key, then press B.</li>
    <li>Enter your username and API key above, then save account settings.</li>
  </ol>;
}

export function DeckyRetroAchievementsCredentialsForm({
  config,
  statusLabel,
  helperCopy,
  saveLabel,
  clearLabel,
  compactSurface = false,
  native = false,
  useSharedFullscreenFooter = false,
  onOpenExternalUrl,
  onGamepadDirection,
  onSave,
  onClear,
}: DeckyRetroAchievementsCredentialsFormProps): JSX.Element {
  const fieldSpecs = getRetroAchievementsCredentialsFieldSpecs();
  const [username, setUsername] = useState(config?.username ?? "");
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [statusCopy, setStatusCopy] = useState(() => getStatusCopy(config, native));
  const [saving, setSaving] = useState(false);
  const [setupHelpExpanded, setSetupHelpExpanded] = useState(false);

  useEffect(() => {
    setUsername(config?.username ?? "");
    setApiKeyDraft("");
    setStatusCopy(getStatusCopy(config, native));
    setSetupHelpExpanded(false);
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

  if (compactSurface) {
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

  if (useSharedFullscreenFooter) {
    const usernameConfigured = username.trim().length > 0;
    const apiKeyConfigured = apiKeyDraft.trim().length > 0 || hasSavedApiKey;
    const inputStyle: CSSProperties = { width: "100%", minWidth: 0, boxSizing: "border-box" };
    const saveMessageIsError = statusCopy.startsWith("Unable") || statusCopy.startsWith("Enter ");
    const showSaveMessage = statusCopy !== getStatusCopy(config);
    return <div data-ac-ra-theme="fullscreen" data-ra-fullscreen-account-form style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
      <div className="ac-ra-settings-input"><DeckyCredentialTextField label={<AccountCredentialStatusLabel label={fieldSpecs.username.label} configured={usernameConfigured} />} value={username} description={undefined} onClick={(event) => markDeckyFullscreenOnScreenKeyboardOpen(event.currentTarget.ownerDocument)} onBlur={(event) => clearDeckyFullscreenOnScreenKeyboardOpen(event.currentTarget.ownerDocument)} onChange={(event) => setUsername(event.currentTarget.value)} style={inputStyle} /></div>
      <div className="ac-ra-settings-input"><DeckyCredentialTextField label={<AccountCredentialStatusLabel label={fieldSpecs.apiKey.label} configured={apiKeyConfigured} />} value={apiKeyDraft} {...apiKeyInputDescriptor} description={undefined} onClick={(event) => markDeckyFullscreenOnScreenKeyboardOpen(event.currentTarget.ownerDocument)} onBlur={(event) => clearDeckyFullscreenOnScreenKeyboardOpen(event.currentTarget.ownerDocument)} onChange={(event) => setApiKeyDraft(event.currentTarget.value)} style={{ ...inputStyle, ...getDeckyCredentialTextFieldMaskStyle() }} /></div>
      {hasSavedApiKey ? <Focusable className="ac-settings-action" noFocusRing role="button" tabIndex={0} aria-label="Setup help" aria-expanded={setupHelpExpanded} onActivate={() => setSetupHelpExpanded((expanded) => !expanded)} onClick={() => setSetupHelpExpanded((expanded) => !expanded)} {...(onGamepadDirection !== undefined ? { onGamepadDirection } : {})} style={{ display: "flex", alignItems: "center", gap: 9, minHeight: 44, padding: "8px 10px", boxSizing: "border-box", border: `1px solid ${steamTheme.color.borderSubtle}`, borderRadius: steamTheme.radius.small, background: raTheme.surface.contentStat, color: steamTheme.color.textPrimary, fontSize: steamTheme.type.fullscreen.metadata, fontWeight: steamTheme.type.weight.strong }}><img alt="" src={infoIconUrl} style={{ width: 17, height: 17, objectFit: "contain", filter: steamTheme.iconFilter.accent }} />Setup help<span aria-hidden="true" style={{ marginLeft: "auto", color: steamTheme.color.accent }}>{setupHelpExpanded ? "−" : "+"}</span></Focusable> : null}
      {!hasSavedApiKey || setupHelpExpanded ? <div style={{ display: "flex", alignItems: "flex-start", gap: 9, padding: "4px 2px" }}><img alt="" src={infoIconUrl} style={{ width: 19, height: 19, flex: "0 0 auto", objectFit: "contain", filter: steamTheme.iconFilter.accent }} /><div style={{ minWidth: 0 }}><FullscreenAccountSetupInstructions onOpenExternalUrl={onOpenExternalUrl} onGamepadDirection={onGamepadDirection} /></div></div> : null}
      <Focusable className="ac-ra-settings-save" data-ac-settings-tone={showSaveMessage && !saveMessageIsError ? "success" : undefined} noFocusRing role="button" aria-label={saving ? "Saving account settings" : saveLabel} aria-disabled={saving} tabIndex={saving ? -1 : 0} onFocus={(event) => clearDeckyFullscreenOnScreenKeyboardOpen(event.currentTarget.ownerDocument)} onGamepadFocus={(event) => clearDeckyFullscreenOnScreenKeyboardOpen((event.currentTarget as HTMLElement).ownerDocument)} onActivate={() => { void handleSave(); }} onClick={() => { void handleSave(); }} {...(onGamepadDirection !== undefined ? { onGamepadDirection } : {})} style={{ ...getSettingsSaveButtonStyle(showSaveMessage && !saveMessageIsError), opacity: saving ? 0.56 : 1 }}>
        {saving ? "Saving…" : saveLabel}
      </Focusable>
      {showSaveMessage && saveMessageIsError ? <div role="status" style={{ color: raTheme.color.danger, fontSize: raTheme.type.fullscreen.caption, textAlign: "right" }}>{statusCopy}</div> : null}
    </div>;
  }

  return (
    <div data-ac-ra-theme="fullscreen" style={getFormStyle()}>
      <div style={getFullscreenInfoCardStyle()}>
        <div style={getFullscreenInfoLabelStyle()}>Setup help</div>
        <div style={getFullscreenInfoDescriptionStyle()}>{RETROACHIEVEMENTS_CREDENTIAL_HELPER_COPY}</div>
      </div>

      <div style={getFullscreenInfoCardStyle()}>
        <div style={getFullscreenInfoLabelStyle()}>{statusLabel}</div>
        <div style={getFullscreenInfoDescriptionStyle()}>{statusCopy}</div>
      </div>

      <PanelSectionRow>
        <DeckyCredentialTextField
          focusOnMount={config === undefined}
          label={fieldSpecs.username.label}
          description={usernameDescription}
          value={username}
          style={getCredentialInputStyle()}
          onClick={(event) => { if (useSharedFullscreenFooter) markDeckyFullscreenOnScreenKeyboardOpen(event.currentTarget.ownerDocument); }}
          onChange={(event) => {
            setUsername(event.currentTarget.value);
          }}
        />
      </PanelSectionRow>

      <PanelSectionRow>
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
          onClick={(event) => { if (useSharedFullscreenFooter) markDeckyFullscreenOnScreenKeyboardOpen(event.currentTarget.ownerDocument); }}
          onChange={(event) => {
            setApiKeyDraft(event.currentTarget.value);
          }}
        />
      </PanelSectionRow>

      <PanelSectionRow>
        <div style={getCompactActionStackStyle()}>
          <DeckyProviderSettingsActionGroup>
            <DeckyCompactPillActionItem
              emphasis="primary"
              label={saveLabel}
              onClick={() => {
                void handleSave();
              }}
            />

            {onClear !== undefined && config !== undefined ? (
              <DeckyCompactPillActionItem
                label={clearLabel ?? "Clear credentials"}
                onClick={() => {
                  void handleClear();
                }}
              />
            ) : null}
          </DeckyProviderSettingsActionGroup>

          <div style={getCompactActionNoteStyle()}>
            Saves your account details and provider options. Leave the API key blank to keep your saved key.
          </div>
          {onClear !== undefined && config !== undefined ? (
            <div style={getCompactActionNoteStyle()}>
              Remove the saved RetroAchievements account from this device.
            </div>
          ) : null}
        </div>
      </PanelSectionRow>
    </div>
  );
}
