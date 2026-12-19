/** 가상화한 표에서 그리지 않은 행들의 자리(높이만 차지한다). */
export function VirtualPad({
  height,
  colSpan
}: {
  height: number
  colSpan: number
}): React.JSX.Element | null {
  if (height <= 0) return null
  return (
    <tr data-virtual-pad aria-hidden="true" style={{ height }}>
      <td colSpan={colSpan} />
    </tr>
  )
}
