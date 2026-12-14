import { DialogButton, DropdownItem, Focusable, Navigation } from "@decky/ui";
import { useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import { reorderVisibleQamProviders, type QamProviderId } from "@core/settings";
import { clearDeckyRetroAchievementsRelatedGameIndex } from "./decky-app-services";
import { DeckyModalScroll, DeckyModalTabs } from "./decky-modal-scroll";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { readDeckySettings, saveDeckySettings, useDeckySettings } from "./decky-settings";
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
import { XboxNetworkAccountControls } from "./providers/xbox-network/ui";
import { DeckyLocalEmulatorProviderSettings, localEmulatorProviderPresentation } from "./providers/xenia/provider-views";
import type { LocalEmulatorProviderKind } from "../../providers/local-emulators/profile";
import { nativeSteamText as t } from "./native-localization";

export type SettingsProvider = "retroachievements" | "steam" | "playstation" | "xbox-network" | LocalEmulatorProviderKind;
type OrderedProvider = { readonly id: QamProviderId; readonly label: string };

const providerOptions = [
  { data: "retroachievements", label: "RetroAchievements" },
  { data: "steam", label: "Steam" },
  { data: "playstation", label: "PlayStation" },
  { data: "xbox-network", label: undefined },
  { data: "xenia", label: localEmulatorProviderPresentation.xenia.label },
  { data: "rpcs3", label: localEmulatorProviderPresentation.rpcs3.label },
  { data: "shadps4", label: localEmulatorProviderPresentation.shadps4.label },
] as const;

function ProviderOrderEditor({ providers, onBack }: { providers: readonly OrderedProvider[]; onBack: () => void }): JSX.Element {
  const { qamProviderOrder } = useDeckySettings();
  const names = new Map(providers.map(({ id, label }) => [id, label]));
  const visible = qamProviderOrder.filter(id => names.has(id));
  const buttons = useRef(new Map<string, HTMLDivElement>());
  const saving = useRef(false);
  const [failed, setFailed] = useState(false);
  const [focusAfterMove, setFocusAfterMove] = useState({ key: `${visible[0]}:1` });
  useLayoutEffect(() => requestDeckySteamGamepadFocusAfterMount(buttons.current.get(focusAfterMove.key)), [focusAfterMove]);

  async function move(id: QamProviderId, direction: -1 | 1): Promise<void> {
    if (saving.current) return;
    const settings = readDeckySettings();
    const current = settings.qamProviderOrder.filter(id => names.has(id));
    const order = reorderVisibleQamProviders(settings.qamProviderOrder, current, id, direction);
    if (order === settings.qamProviderOrder) return;
    saving.current = true;
    try {
      const saved = await saveDeckySettings({ ...settings, qamProviderOrder: order });
      setFailed(!saved);
      if (!saved) return;
      const newIndex = current.indexOf(id) + direction;
      const atEdge = direction === -1 ? newIndex === 0 : newIndex === current.length - 1;
      setFocusAfterMove({ key: `${id}:${atEdge ? -direction : direction}` });
    } finally { saving.current = false; }
  }

  return <DeckyModalScroll kind="provider-settings">
    <Focusable flow-children="column" tabIndex={-1} data-ac-provider-order style={{ display: "grid", gap: ".5rem", minWidth: 0 }}>
      <DialogButton focusable onClick={onBack} style={{ margin: 0, minHeight: "2.75rem" }}>{t("qamGamesBack")}</DialogButton>
      <strong>{t("qamProviderOrder")}</strong>
      {failed && <div role="alert">{t("qamSaveProviderFailed")}</div>}
      {visible.map((id, index) => <Focusable key={id} flow-children="left-right" tabIndex={-1} data-ac-provider-order-row={id}
        style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto auto", alignItems: "center", gap: ".5rem" }}>
        <span style={{ overflowWrap: "anywhere" }}>{names.get(id)}</span>
        {([-1, 1] as const).map(direction => {
          const buttonKey = `${id}:${direction}`;
          const unavailable = visible[index + direction] === undefined;
          const label = t(direction === -1 ? "qamProviderMoveUp" : "qamProviderMoveDown", { provider: names.get(id) ?? id });
          return <DialogButton key={direction} ref={element => {
            if (element === null) buttons.current.delete(buttonKey);
            else buttons.current.set(buttonKey, element);
          }} focusable={!unavailable} disabled={unavailable} aria-label={label} onOKActionDescription={label}
            preferredFocus={buttonKey === focusAfterMove.key}
            onClick={() => { void move(id, direction); }}
            style={{ margin: 0, width: "2.75rem", minWidth: "2.75rem", minHeight: "2.75rem", display: "grid", placeItems: "center", padding: 0 }}>
            <DeckyQamDesignIcon name={direction === -1 ? "chevron-up" : "chevron-down"} />
          </DialogButton>;
        })}
      </Focusable>)}
    </Focusable>
  </DeckyModalScroll>;
}

export function DeckyNativeProviderSettingsModalContent({
  initialProvider, advancedBack, chooseProvider = false, settingsProviders, orderedProviders, close, restoreLauncher,
}: {
  readonly initialProvider: SettingsProvider;
  readonly advancedBack: MutableRefObject<(() => void) | undefined>;
  readonly chooseProvider?: boolean;
  readonly settingsProviders?: readonly SettingsProvider[];
  readonly orderedProviders?: readonly OrderedProvider[];
  readonly close: () => void;
  readonly restoreLauncher: () => void;
}): JSX.Element {
  const [provider, setProvider] = useState<SettingsProvider | undefined>(chooseProvider ? undefined : initialProvider);
  const [advanced, setAdvanced] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const orderButton = useRef<HTMLDivElement>(null);
  const restoreOrderFocus = useRef(false);
  const toggleLabel = useRef<HTMLSpanElement>(null);
  const advancedContent = useRef<HTMLDivElement>(null);
  const restoreToggleFocus = useRef(false);
  const chooserButtons = useRef(new Map<SettingsProvider, HTMLDivElement>());
  const chooserBackButton = useRef<HTMLDivElement>(null);
  const previousProvider = useRef<SettingsProvider>();
  const configs = useDeckyProviderConfigs();
  const providerTabs = settingsProviders !== undefined && settingsProviders.length > 0;
  const options = providerOptions.map(({ data, label }) => ({ data, label: label ?? t("xboxNetworkProvider") }));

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
    if (ordering) {
      advancedBack.current = backFromOrder;
      return () => { advancedBack.current = undefined; };
    }
    if (restoreOrderFocus.current) {
      restoreOrderFocus.current = false;
      return requestDeckySteamGamepadFocusAfterMount(orderButton.current);
    }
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
  }, [advanced, advancedBack, chooseProvider, ordering, provider]);

  useLayoutEffect(() => {
    if (restoreToggleFocus.current) {
      restoreToggleFocus.current = false;
      const button = toggleLabel.current?.closest<HTMLElement>("button, [role='button'], .Focusable");
      return requestDeckySteamGamepadFocusAfterMount(button);
    }
  }, [advanced, provider]);

  function backFromOrder(): void {
    restoreOrderFocus.current = true;
    setOrdering(false);
  }

  if (ordering && orderedProviders !== undefined) return <ProviderOrderEditor providers={orderedProviders} onBack={backFromOrder} />;

  if (provider === undefined) {
    return <DeckyModalScroll kind="provider-settings">
      <div data-ac-add-provider-chooser data-ac-add-provider-rows style={{ display: "grid", gap: "0.5rem", minWidth: 0 }}>
        {options.map(({ data, label }, index) => <DialogButton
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
      tabs={options.filter(({ data }) => settingsProviders.includes(data)).map(({ data, label }) => ({ id: data, label }))} /> : null}
    <DeckyModalScroll key={providerTabs ? provider : undefined} kind="provider-settings">
      {!chooseProvider && orderedProviders !== undefined && orderedProviders.length > 1 && <DialogButton
        ref={orderButton} focusable onClick={() => setOrdering(true)} style={{ width: "100%", margin: "0 0 .5rem", minHeight: "2.75rem" }}>
        {t("qamProviderOrder")}
      </DialogButton>}
      {providerTabs ? null : chooseProvider && (localEmulator !== undefined || provider === "xbox-network") ? <div data-ac-local-emulator-setup-heading={localEmulator}
        style={{ display: "grid", gap: ".5rem", marginBlockEnd: ".5rem", minWidth: 0 }}>
        <h3 style={{ margin: 0 }}>{options.find(option => option.data === provider)?.label}</h3>
        <DialogButton ref={chooserBackButton} focusable onClick={backToChooser}
          style={{ margin: 0, minHeight: "2.75rem" }}>{t("qamChooseProvider")}</DialogButton>
      </div> : chooseProvider ? <>
        <h3>{options.find(option => option.data === provider)?.label}</h3>
        {!advanced && <DialogButton ref={chooserBackButton} focusable onClick={backToChooser}>{t("qamChooseProvider")}</DialogButton>}
      </> :
      <DropdownItem label={t("qamProvider")} menuLabel={t("qamChooseProvider")} selectedOption={provider} rgOptions={options}
        onChange={({ data }) => {
          const selected = options.find(option => option.data === data);
          if (selected) setProvider(selected.data);
        }}
      />}
      {!providerTabs && hasSeparateSettings && <DialogButton style={{ marginBlock: 8 }} onClick={advanced ? backToAccount : () => setAdvanced(true)}>
        <span ref={toggleLabel}>{t(advanced ? "qamBackAccount" : "qamSettings")}</span>
      </DialogButton>}
      {(!providerTabs || !showSettings) && <Focusable hidden={advanced} flow-children="column" {...{ childFocusDisabled: advanced, focusable: false }}>
        {localEmulator !== undefined ? <DeckyLocalEmulatorProviderSettings kind={localEmulator} />
          : provider === "playstation" ? <PsnAccountControls closeAccountDialog={close} restoreLauncher={restoreLauncher} />
          : provider === "xbox-network" ? <XboxNetworkAccountControls closeAccountDialog={close} />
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
  initialProvider, settingsProviders, orderedProviders, onClose = () => undefined, chooseProvider = false,
}: {
  readonly initialProvider?: SettingsProvider;
  readonly onClose?: () => void;
  readonly chooseProvider?: boolean;
  readonly settingsProviders?: readonly SettingsProvider[];
  readonly orderedProviders?: readonly OrderedProvider[];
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
      {...(orderedProviders === undefined ? {} : { orderedProviders })}
      close={close} restoreLauncher={onClose} />,
  });
}
