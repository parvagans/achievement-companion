import { DropdownItem } from "@decky/ui";
import { acCollectionIssue, acCollectionOptions, acNewCollection, type AcCollectionChoice } from "./ac-add-game-collections";
import { DeckyTextField } from "./decky-text-field";
import { useDeckyCompactDropdownPopupGuard } from "./decky-compact-dropdown-popup-guard";
import { nativeSteamText as t } from "./native-localization";

export function AcCollectionFields({ collection, setCollection, busy }: {
  collection: AcCollectionChoice; setCollection: React.Dispatch<React.SetStateAction<AcCollectionChoice>>; busy: boolean;
}) {
  const guard = useDeckyCompactDropdownPopupGuard();
  const collectionIssue = acCollectionIssue(collection);
  return <>
    <DropdownItem label={t("acCollection")} menuLabel={t("acCollection")} layout="inline"
      childrenContainerWidth="max" selectedOption={collection.option} onMenuWillOpen={guard} disabled={busy}
      rgOptions={[
        { data: "", label: t("acCollectionNone") },
        { data: acNewCollection, label: t("acCollectionCreate") },
        ...acCollectionOptions(),
      ]}
      onChange={({ data }) => {
        if (!busy) setCollection(previous => ({ ...previous, option: data }));
      }} />
    {collectionIssue && <div role="status">{t(collectionIssue)}</div>}
    {collection.option === acNewCollection && <DeckyTextField label={t("acCollectionName")}
      disabled={busy} value={collection.name} onChange={event => {
        const name = event.currentTarget.value;
        setCollection(previous => ({ ...previous, name }));
      }} />}
  </>;
}
