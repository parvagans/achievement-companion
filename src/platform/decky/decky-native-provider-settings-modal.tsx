import { DialogButton, DropdownItem, Focusable, Navigation, ScrollPanel } from "@decky/ui";
import { useLayoutEffect, useRef, useState, type CSSProperties, type MutableRefObject } from "react";
import { clearDeckyRetroAchievementsRelatedGameIndex } from "./decky-app-services";
import { DeckyFullScreenSettingsPage } from "./decky-full-screen-settings-page";
import { readDeckySettings } from "./decky-settings";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { useDeckyProviderConfigs } from "./providers/provider-config-store";
import { writeDeckyRetroAchievementsProviderConfig } from "./providers/retroachievements/config";
import { DeckyRetroAchievementsCredentialsForm } from "./providers/retroachievements/credentials-form";
import { DeckyRetroAchievementsProviderSettingsPage } from "./providers/retroachievements/provider-settings-page";
import { writeValidatedDeckySteamProviderConfig } from "./providers/steam/config";
import { DeckySteamProviderCredentialsForm } from "./providers/steam/credentials-form";
import { PsnAccountControls } from "./providers/playstation/shortcut-controls";
import { nativeSteamText as t } from "./native-localization";

export type SettingsProvider = "retroachievements" | "steam" | "playstation";

// Leave room for Steam’s overlay padding, dialog title, and fixed Close action.
const accountScrollProps = {
  style: { minHeight: 0, maxHeight: "clamp(100px, calc(100dvh - 290px), 360px)" } satisfies CSSProperties,
  "flow-children": "column",
  scrollPaddingTop: 8,
  scrollPaddingBottom: 8,
};

const providerOptions = [
  { data: "retroachievements", label: "RetroAchievements" },
  { data: "steam", label: "Steam" },
  { data: "playstation", label: "PlayStation" },
] as const;

export function DeckyNativeProviderSettingsModalContent({
  initialProvider, advancedBack, chooseProvider = false, settingsProviders, close, restoreLauncher,
}: {
  readonly initialProvider: SettingsProvider;
  readonly advancedBack: MutableRefObject<(() => void) | undefined>;
  readonly chooseProvider?: boolean;
  readonly settingsProviders?: readonly SettingsProvider[];
  readonly close: () => void;
  readonly restoreLauncher: () => void;
}): JSX.Element {
  const [provider, setProvider] = useState<SettingsProvider | undefined>(chooseProvider ? undefined : initialProvider);
  const [advanced, setAdvanced] = useState(false);
  const toggleLabel = useRef<HTMLSpanElement>(null);
  const advancedContent = useRef<HTMLDivElement>(null);
  const restoreToggleFocus = useRef(false);
  const chooserButtons = useRef(new Map<SettingsProvider, HTMLDivElement>());
  const chooserBackButton = useRef<HTMLDivElement>(null);
  const previousProvider = useRef<SettingsProvider>();
  const configs = useDeckyProviderConfigs();
  const providerTabs = settingsProviders !== undefined && settingsProviders.length > 0;

  const backToAccount = (): void => {
    restoreToggleFocus.current = true;
    setAdvanced(false);
  };

  const backToChooser = (): void => {
    previousProvider.current = provider;
    setAdvanced(false);
    setProvider(undefined);
  };

  useLayoutEffect(() => {
    if (advanced) {
      advancedBack.current = backToAccount;
      const cancelFocus = requestDeckySteamGamepadFocusAfterMount(advancedContent.current);
      return () => {
        advancedBack.current = undefined;
        cancelFocus();
      };
    }
    if (chooseProvider && provider !== undefined) {
      advancedBack.current = backToChooser;
      const cancelFocus = restoreToggleFocus.current ? undefined : requestDeckySteamGamepadFocusAfterMount(chooserBackButton.current);
      return () => { advancedBack.current = undefined; cancelFocus?.(); };
    }
    if (chooseProvider && previousProvider.current !== undefined) {
      const target = chooserButtons.current.get(previousProvider.current);
      previousProvider.current = undefined;
      return requestDeckySteamGamepadFocusAfterMount(target);
    }
  }, [advanced, advancedBack, chooseProvider, provider]);

  useLayoutEffect(() => {
    if (restoreToggleFocus.current) {
      restoreToggleFocus.current = false;
      const button = toggleLabel.current?.closest<HTMLElement>("button, [role='button'], .Focusable");
      return requestDeckySteamGamepadFocusAfterMount(button);
    }
  }, [advanced, provider]);

  if (provider === undefined) {
    return <ScrollPanel {...accountScrollProps} data-ac-add-provider-chooser>
      <div data-ac-add-provider-rows style={{ display: "grid", gap: "0.5rem", minWidth: 0 }}>
        {providerOptions.map(({ data, label }, index) => <DialogButton
          key={data} focusable preferredFocus={index === 0}
          style={{ margin: 0, minHeight: "2.75rem", padding: "0.5rem 1rem", whiteSpace: "normal" }}
          ref={element => { if (element) chooserButtons.current.set(data, element); else chooserButtons.current.delete(data); }}
          onClick={() => setProvider(data)}>{label}</DialogButton>)}
      </div>
    </ScrollPanel>;
  }

  const showSettings = (providerTabs || advanced) && provider !== "playstation";
  return <>
    {providerTabs ? <Focusable flow-children="row" role="group" aria-label={t("qamProvider")} {...{ focusable: false }}
      data-ac-provider-settings-tabs style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem" }}>
      {providerOptions.filter(({ data }) => settingsProviders.includes(data)).map(({ data, label }) => <DialogButton
        key={data} focusable preferredFocus={data === initialProvider} aria-pressed={data === provider}
        style={{ flex: "1 1 0", minWidth: 0, margin: 0, minHeight: "2.75rem", padding: "0.5rem", whiteSpace: "normal",
          overflowWrap: "anywhere", boxShadow: data === provider ? "inset 0 -2px currentColor" : undefined }}
        onClick={() => setProvider(data)}>{label}</DialogButton>)}
    </Focusable> : null}
    <ScrollPanel key={providerTabs ? provider : undefined} {...accountScrollProps} data-ac-provider-account-scroll="true">
      {providerTabs ? null : chooseProvider ? <>
        <h3>{providerOptions.find(option => option.data === provider)?.label}</h3>
        {!advanced && <DialogButton ref={chooserBackButton} focusable onClick={backToChooser}>{t("qamChooseProvider")}</DialogButton>}
      </> :
      <DropdownItem label={t("qamProvider")} menuLabel={t("qamChooseProvider")} selectedOption={provider} rgOptions={[...providerOptions]}
        onChange={({ data }) => {
          const selected = providerOptions.find(option => option.data === data);
          if (selected) setProvider(selected.data);
        }}
      />}
      {!providerTabs && provider !== "playstation" && <DialogButton style={{ marginBlock: 8 }} onClick={advanced ? backToAccount : () => setAdvanced(true)}>
        <span ref={toggleLabel}>{t(advanced ? "qamBackAccount" : "qamSettings")}</span>
      </DialogButton>}
      {(!providerTabs || !showSettings) && <Focusable hidden={advanced} flow-children="column" {...{ childFocusDisabled: advanced, focusable: false }}>
        {provider === "playstation" ? <PsnAccountControls closeAccountDialog={close} restoreLauncher={restoreLauncher} />
          : provider === "steam" ? <DeckySteamProviderCredentialsForm native config={configs.steam}
            statusLabel={t("qamAccountStatus")} saveLabel={t("qamSaveAccount")} onSave={writeValidatedDeckySteamProviderConfig}
          /> : <DeckyRetroAchievementsCredentialsForm native config={configs.retroAchievements}
            statusLabel={t("qamAccountStatus")} saveLabel={t("qamSaveAccount")}
            onSave={(config, apiKeyDraft) => {
              const settings = readDeckySettings();
              return writeDeckyRetroAchievementsProviderConfig({
                ...config,
                recentAchievementsCount: config.recentAchievementsCount ?? settings.recentAchievementsCount,
                recentlyPlayedCount: config.recentlyPlayedCount ?? settings.recentlyPlayedCount,
              }, apiKeyDraft);
            }}
          />}
      </Focusable>}
      {showSettings && <Focusable ref={advancedContent} flow-children="column" {...{ focusable: false }} data-ac-provider-advanced-settings="true">
        {provider === "steam"
          ? <DeckyFullScreenSettingsPage embeddedAdvanced onOpenExternalUrl={(url) => Navigation.NavigateToExternalWeb(url)} />
          : <DeckyRetroAchievementsProviderSettingsPage embeddedAdvanced providerId={provider}
            onBack={backToAccount} onRebuildSubsetIndex={clearDeckyRetroAchievementsRelatedGameIndex} />}
      </Focusable>}
    </ScrollPanel>
  </>;
}

export function openDeckyNativeProviderSettingsModal({
  initialProvider, settingsProviders, onClose, chooseProvider = false,
}: {
  readonly initialProvider?: SettingsProvider;
  readonly onClose: () => void;
  readonly chooseProvider?: boolean;
  readonly settingsProviders?: readonly SettingsProvider[];
}): void {
  const firstConfigured = providerOptions.find(({ data }) => settingsProviders?.includes(data))?.data;
  const launchChooser = chooseProvider || (settingsProviders !== undefined && firstConfigured === undefined);
  const advancedBack: MutableRefObject<(() => void) | undefined> = { current: undefined };
  openDeckyStandardModal({
    title: t(launchChooser ? "qamChooseProvider" : "qamProviderSettings"),
    closeLabel: t("close"),
    viewportSafe: true,
    preserveCompactSession: true,
    onClose,
    onBack: () => {
      if (advancedBack.current === undefined) return false;
      advancedBack.current();
      return true;
    },
    renderContent: close => <DeckyNativeProviderSettingsModalContent initialProvider={firstConfigured ?? initialProvider ?? "retroachievements"}
      advancedBack={advancedBack} chooseProvider={launchChooser} {...(!launchChooser && settingsProviders !== undefined ? { settingsProviders } : {})}
      close={close} restoreLauncher={onClose} />,
  });
}
