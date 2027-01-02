import { acDisplayName } from "./ac-player-name";
import { openPlayer } from "./ac-player-dialog";
import { AcLevel } from "./ac-level";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { Focusable } from "@decky/ui";
import { comparisonSyncEnabled } from "./ac-cloud-sync";
import { requestCommunityPlayers, type CloudPlayer } from "./ac-cloud-players";
import { communityLabels } from "./ac-community-labels";
import {
  CommunityButton,
  CommunityScopes,
  CommunityNotice,
  CommunityPager,
  communityPlayerStyles,
  useCommunityScopeTriggers,
} from "./ac-community-player-controls";
import { DeckyTextField } from "./decky-text-field";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { readNativeSteamLocale, nativeSteamText as t } from "./native-localization";

type Scope = "community" | "following" | "friends" | "hidden";
export function CommunityPlayers({ viewer }: { viewer: string }) {
  const labels = communityLabels[readNativeSteamLocale()];
  const [scope, setScope] = useState<Scope>("community");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [pages, setPages] = useState<(string | null)[]>([null]);
  const [snapshot, setSnapshot] = useState<{ players: CloudPlayer[]; next?: string | null | undefined } | null>();
  const invalid = !!query && !/^(?:AC-[A-F0-9]{20}|(?=[a-z0-9_]*[a-z])[a-z0-9_]{1,20})$/i.test(query);
  const [attempt, setAttempt] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const focus = () => requestDeckySteamGamepadFocusAfterMount(
    root.current?.querySelector<HTMLElement>("[data-ac-community-entry]"),
  );
  const pendingScopeFocus = useRef(false);
  useLayoutEffect(() => {
    if (!pendingScopeFocus.current) return;
    pendingScopeFocus.current = false;
    return focus();
  }, [scope]);
  function reset(value: Scope) {
    setScope(value);
    setPages([null]);
    setQuery("");
    setDraft("");
    setSnapshot(undefined);
  }
  useCommunityScopeTriggers(root, scope, next => {
    pendingScopeFocus.current = true;
    reset(next);
  });
  const reload = () => {
    setAttempt((x) => x + 1);
    focus();
  };
  useEffect(() => {
    if (invalid) return;
    let active = true;
    setSnapshot(undefined);
    async function read() {
      if (!(await comparisonSyncEnabled(viewer)) || !active) throw Error();
      const result = await requestCommunityPlayers(
        viewer,
        scope === "community"
          ? { action: "directory", cursor: pages.at(-1) ?? null, ...(query ? { query } : {}) }
          : { action: "read" },
      );
      if (!active) return;
      if (!result.players) throw Error();
      const players =
        scope === "community"
          ? result.players
          : result.players.filter((p) =>
              scope === "hidden"
                ? p.muted || p.relation === "blocked"
                : !p.muted && (p.relation === "friend" || (scope === "following" && p.relation === "favorite")),
            );
      setSnapshot({ players, next: result.nextCursor });
    }
    void read().catch(() => {
      if (active) setSnapshot(null);
    });
    return () => {
      active = false;
    };
  }, [viewer, scope, query, pages, attempt]);
  return (
    <div className="ac-community-social" data-ac-community-players="" ref={root}>
      <style>{communityPlayerStyles}</style>
      <CommunityScopes
        value={scope}
        onChange={reset}
        label={labels.players}
        safetyEntry={scope !== "community"}
        options={[
          { value: "community", label: labels.global },
          { value: "following", label: t("acPlayersFollowing") },
          { value: "friends", label: t("acPlayersFriends") },
          { value: "hidden", label: t("acPlayersSafety"), icon: "settings" },
        ]}
      />
      {scope === "community" && (
        <Focusable
          tabIndex={-1}
          flow-children="left-right"
          style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 6 }}
        >
          <DeckyTextField
            aria-label={labels.playersSearchHint}
            placeholder={labels.playersSearchHint}
            value={draft}
            bShowClearAction
            autoComplete="off"
            autoCorrect="off"
            onChange={(e) => {
              setDraft(e.currentTarget.value);
              if (!e.currentTarget.value && query) reset("community");
            }}
          />
          <CommunityButton data-ac-community-entry
            onSelect={() => {
              setQuery(draft.trim());
              setPages([null]);
            }}
          >
            {t("acPlayersSearch")}
          </CommunityButton>
          <CommunityButton aria-haspopup="dialog" onSelect={() => openPlayer(viewer,
            { id: "", name: t("acBoardYou"), self:true }, root.current?.ownerDocument.activeElement as HTMLElement)}>
            {t("acBoardYou")}
          </CommunityButton>
        </Focusable>
      )}
      {invalid ? (
        <CommunityNotice>{labels.playersInvalidSearch}</CommunityNotice>
      ) : snapshot === null ? (
        <CommunityNotice onRetry={reload} retryLabel={labels.retry}>
          {labels.unavailable}
        </CommunityNotice>
      ) : !snapshot ? (
        <CommunityNotice>{labels.loading}</CommunityNotice>
      ) : !snapshot.players.length ? (
        <CommunityNotice>
          {scope === "community"
            ? t("acPlayersNotFound")
            : scope === "friends"
              ? labels.playersNoFriends
              : scope === "following"
                ? labels.playersNoFollowing
                : t("acPlayersNoSafety")}
        </CommunityNotice>
      ) : (
        snapshot.players.map((p) => (
          <div key={p.id}>
            <CommunityButton
              aria-haspopup="dialog"
              className="ac-community-player-heading"
              onSelect={() => openPlayer(viewer, { id:p.id, name:acDisplayName(p), restricted:p.relation === "blocked" || p.muted },
                root.current?.ownerDocument.activeElement as HTMLElement, reload)}
            >
              <strong>{acDisplayName(p)}</strong><AcLevel level={p.level} />
              <span className="ac-community-player-badge">
                {p.relation === "friend"
                  ? t("acPlayersFriends")
                  : p.relation === "favorite"
                    ? t("acPlayersFollowing")
                    : ""}{" "}
                &rsaquo;
              </span>
            </CommunityButton>
          </div>
        ))
      )}
      {(pages.length > 1 || snapshot?.next) && (
        <CommunityPager
          previous={labels.previous}
          next={labels.next}
          label={String(pages.length)}
          disabled={!snapshot}
          onPrevious={
            pages.length === 1
              ? undefined
              : () => {
                  setPages(pages.slice(0, -1));
                                focus();
                }
          }
          onNext={
            !snapshot?.next
              ? undefined
              : () => {
                  setPages([...pages, snapshot.next!]);
                                focus();
                }
          }
        />
      )}
    </div>
  );
}
