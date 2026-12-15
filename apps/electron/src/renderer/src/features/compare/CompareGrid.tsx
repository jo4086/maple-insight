import { CompareSplitContext, useCompareSplit } from './compare-split'

export function CompareGrid({ children }: { children: React.ReactNode }): React.JSX.Element {
  const split_ = useCompareSplit()
  const { gridRef, ...split } = split_
  return (
    <CompareSplitContext.Provider value={split}>
      <div
        ref={gridRef}
        style={{ '--compare-body-width': `${split.width}px` } as React.CSSProperties}
        className="grid min-w-0 divide-y divide-app-border border-y border-app-border bg-app-surface xl:h-full xl:min-h-0 xl:grid-cols-[290px_minmax(460px,var(--compare-body-width))_minmax(280px,1fr)] xl:divide-y-0 xl:overflow-hidden"
      >
        {children}
      </div>
    </CompareSplitContext.Provider>
  )
}
