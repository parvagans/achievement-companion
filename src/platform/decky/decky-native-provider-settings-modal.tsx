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
import { nativeSteamText as t } from "./native-localization";

type SettingsProvider = "retroachievements" | "steam";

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
];

export function DeckyNativeProviderSettingsModalContent({ initialProvider, advancedBack }: {
  readonly initialProvider: SettingsProvider;
  readonly advancedBack: MutableRefObject<(() => void) | undefined>;
}): JSX.Element {
  const [provider, setProvider] = useState(initialProvider);
  const [advanced, setAdvanced] = useState(false);
  const toggleLabel = useRef<HTMLSpanElement>(null);
  const advancedContent = useRef<HTMLDivElement>(null);
  const restoreToggleFocus = useRef(false);
  const configs = useDeckyProviderConfigs();

  const backToAccount = (): void => {
    restoreToggleFocus.current = true;
    setAdvanced(false);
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
    if (restoreToggleFocus.current) {
      restoreToggleFocus.current = false;
      const button = toggleLabel.current?.closest<HTMLElement>("button, [role='button'], .Focusable");
      return requestDeckySteamGamepadFocusAfterMount(button);
    }
  }, [advanced, advancedBack, provider]);

  return <ScrollPanel {...accountScrollProps} data-ac-provider-account-scroll="true">
    <DropdownItem label={t("qamProvider")} menuLabel={t("qamChooseProvider")} selectedOption={provider} rgOptions={providerOptions}
      onChange={({ data }) => {
        if (data === "steam" || data === "retroachievements") setProvider(data);
      }}
    />
    <DialogButton style={{ marginBlock: 8 }} onClick={advanced ? backToAccount : () => setAdvanced(true)}>
      <span ref={toggleLabel}>{t(advanced ? "qamBackAccount" : "qamAdvanced")}</span>
    </DialogButton>
    <Focusable hidden={advanced} flow-children="column" {...{ childFocusDisabled: advanced, focusable: false }}>
      {provider === "steam" ? <DeckySteamProviderCredentialsForm native config={configs.steam}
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
    </Focusable>
    {advanced && <Focusable ref={advancedContent} flow-children="column" {...{ focusable: false }} data-ac-provider-advanced-settings="true">
      {provider === "steam"
        ? <DeckyFullScreenSettingsPage embeddedAdvanced onOpenExternalUrl={(url) => Navigation.NavigateToExternalWeb(url)} />
        : <DeckyRetroAchievementsProviderSettingsPage embeddedAdvanced providerId={provider}
          onBack={backToAccount} onRebuildSubsetIndex={clearDeckyRetroAchievementsRelatedGameIndex} />}
    </Focusable>}
  </ScrollPanel>;
}

export function openDeckyNativeProviderSettingsModal({
  initialProvider = "retroachievements", onClose,
}: {
  readonly initialProvider?: SettingsProvider;
  readonly onClose: () => void;
}): void {
  const advancedBack: MutableRefObject<(() => void) | undefined> = { current: undefined };
  openDeckyStandardModal({
    title: t("qamProviderSettings"),
    closeLabel: t("close"),
    viewportSafe: true,
    preserveCompactSession: true,
    onClose,
    onBack: () => {
      if (advancedBack.current === undefined) return false;
      advancedBack.current();
      return true;
    },
    renderContent: () => <DeckyNativeProviderSettingsModalContent initialProvider={initialProvider} advancedBack={advancedBack} />,
  });
}
