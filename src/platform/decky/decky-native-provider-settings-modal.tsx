import { DialogButton, DropdownItem, Focusable, Navigation } from "@decky/ui";
import { useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import { clearDeckyRetroAchievementsRelatedGameIndex } from "./decky-app-services";
import { DeckyModalScroll, DeckyModalTabs } from "./decky-modal-scroll";
import { readDeckySettings } from "./decky-settings";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { useDeckyProviderConfigs } from "./providers/provider-config-store";
import { writeDeckyRetroAchievementsProviderConfig } from "./providers/retroachievements/config";
import { DeckyRetroAchievementsCredentialsForm } from "./providers/retroachievements/credentials-form";
import { DeckyRetroAchievementsProviderSettingsPage } from "./providers/retroachievements/provider-settings-page";
import { writeValidatedDeckySteamProviderConfig } from "./providers/steam/config";
import { DeckySteamProviderCredentialsForm } from "./providers/steam/credentials-form";
import { DeckySteamProviderSettingsPage } from "./providers/steam/provider-settings-page";
import { PsnAccountControls } from "./providers/playstation/shortcut-controls";
import { DeckyLocalEmulatorProviderSettings, localEmulatorProviderPresentation } from "./providers/xenia/provider-views";
import type { LocalEmulatorProviderKind } from "./providers/xenia/provider-state";
import { nativeSteamText as t } from "./native-localization";

export type SettingsProvider = "retroachievements" | "steam" | "playstation" | LocalEmulatorProviderKind;

const providerOptions = [
  { data: "retroachievements", label: "RetroAchievements" },
  { data: "steam", label: "Steam" },
  { data: "playstation", label: "PlayStation" },
  { data: "xenia", label: localEmulatorProviderPresentation.xenia.label },
  { data: "rpcs3", label: localEmulatorProviderPresentation.rpcs3.label },
  { data: "shadps4", label: localEmulatorProviderPresentation.shadps4.label },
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
    return <DeckyModalScroll kind="provider-settings">
      <div data-ac-add-provider-chooser data-ac-add-provider-rows style={{ display: "grid", gap: "0.5rem", minWidth: 0 }}>
        {providerOptions.map(({ data, label }, index) => <DialogButton
          key={data} focusable preferredFocus={index === 0}
          style={{ margin: 0, minHeight: "2.75rem", padding: "0.5rem 1rem", whiteSpace: "normal" }}
          ref={element => { if (element) chooserButtons.current.set(data, element); else chooserButtons.current.delete(data); }}
          onClick={() => setProvider(data)}>{label}</DialogButton>)}
      </div>
    </DeckyModalScroll>;
  }

  const hasSeparateSettings = provider === "retroachievements" || provider === "steam";
  const localEmulator = provider === "xenia" || provider === "rpcs3" || provider === "shadps4" ? provider : undefined;
  const showSettings = (providerTabs || advanced) && hasSeparateSettings;
  return <>
    {providerTabs ? <DeckyModalTabs label={t("qamProvider")} active={provider} onSelect={setProvider}
      tabs={providerOptions.filter(({ data }) => settingsProviders.includes(data)).map(({ data, label }) => ({ id: data, label }))} /> : null}
    <DeckyModalScroll key={providerTabs ? provider : undefined} kind="provider-settings">
      {providerTabs ? null : chooseProvider && localEmulator !== undefined ? <div data-ac-local-emulator-setup-heading={localEmulator}
        style={{ display: "grid", gap: ".5rem", marginBlockEnd: ".5rem", minWidth: 0 }}>
        <h3 style={{ margin: 0 }}>{localEmulatorProviderPresentation[localEmulator].label}</h3>
        <DialogButton ref={chooserBackButton} focusable onClick={backToChooser}
          style={{ margin: 0, minHeight: "2.75rem" }}>{t("qamChooseProvider")}</DialogButton>
      </div> : chooseProvider ? <>
        <h3>{providerOptions.find(option => option.data === provider)?.label}</h3>
        {!advanced && <DialogButton ref={chooserBackButton} focusable onClick={backToChooser}>{t("qamChooseProvider")}</DialogButton>}
      </> :
      <DropdownItem label={t("qamProvider")} menuLabel={t("qamChooseProvider")} selectedOption={provider} rgOptions={[...providerOptions]}
        onChange={({ data }) => {
          const selected = providerOptions.find(option => option.data === data);
          if (selected) setProvider(selected.data);
        }}
      />}
      {!providerTabs && hasSeparateSettings && <DialogButton style={{ marginBlock: 8 }} onClick={advanced ? backToAccount : () => setAdvanced(true)}>
        <span ref={toggleLabel}>{t(advanced ? "qamBackAccount" : "qamSettings")}</span>
      </DialogButton>}
      {(!providerTabs || !showSettings) && <Focusable hidden={advanced} flow-children="column" {...{ childFocusDisabled: advanced, focusable: false }}>
        {localEmulator !== undefined ? <DeckyLocalEmulatorProviderSettings kind={localEmulator} />
          : provider === "playstation" ? <PsnAccountControls closeAccountDialog={close} restoreLauncher={restoreLauncher} />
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
          ? <DeckySteamProviderSettingsPage onOpenExternalUrl={(url) => Navigation.NavigateToExternalWeb(url)} />
          : <DeckyRetroAchievementsProviderSettingsPage onRebuildSubsetIndex={clearDeckyRetroAchievementsRelatedGameIndex} />}
      </Focusable>}
    </DeckyModalScroll>
  </>;
}

export function openDeckyNativeProviderSettingsModal({
  initialProvider, settingsProviders, onClose = () => undefined, chooseProvider = false,
}: {
  readonly initialProvider?: SettingsProvider;
  readonly onClose?: () => void;
  readonly chooseProvider?: boolean;
  readonly settingsProviders?: readonly SettingsProvider[];
}): void {
  const firstConfigured = providerOptions.find(({ data }) => settingsProviders?.includes(data))?.data;
  const startingProvider = settingsProviders === undefined || (initialProvider !== undefined && settingsProviders.includes(initialProvider))
    ? initialProvider : firstConfigured;
  const launchChooser = chooseProvider || (settingsProviders !== undefined && firstConfigured === undefined);
  const advancedBack: MutableRefObject<(() => void) | undefined> = { current: undefined };
  openDeckyStandardModal({
    title: t(launchChooser ? "qamChooseProvider" : "qamProviderSettings"),
    closeLabel: t("close"),
    viewportSafe: true,
    fitSteamContent: true,
    preserveCompactSession: true,
    onClose,
    onBack: () => {
      if (advancedBack.current === undefined) return false;
      advancedBack.current();
      return true;
    },
    renderContent: close => <DeckyNativeProviderSettingsModalContent initialProvider={startingProvider ?? "retroachievements"}
      advancedBack={advancedBack} chooseProvider={launchChooser} {...(!launchChooser && settingsProviders !== undefined ? { settingsProviders } : {})}
      close={close} restoreLauncher={onClose} />,
  });
}
