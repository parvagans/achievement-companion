export function DeckyQamStateSkeleton({ label, rows = 5 }: { readonly label: string; readonly rows?: number }): JSX.Element {
  return <div data-ac-qam-state-skeleton role="status" aria-label={label} aria-busy="true">
    {Array.from({ length: rows }, (_, index) => <div data-ac-qam-state-skeleton-row key={index} aria-hidden="true">
      <span /><span><i /><i /></span>
    </div>)}
  </div>;
}
