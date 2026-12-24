import { SkillIcon } from './SkillIcon'

/**
 * 코어 합성 아이콘 규칙(사용자 2026-12-23). 조각 순서는 아이콘 문서(sixth/md/mastery-icon.md) 또는 제목 줄 순서(core-rows.ts iconIds, 최대 6).
 * 인게임과 같을 필요는 없고 조합만 보이면 된다(사용자).
 * - 2개: \ 대각선. 1번 왼쪽 아래, 2번 오른쪽 위
 * - 3개: Y. 1번 위, 2번 왼쪽, 3번 오른쪽
 * - 4개: X. 1번 위, 2번 오른쪽, 3번 아래, 4번 왼쪽
 * - 5·6개: 가운데에서 부채꼴로 나눈다. 1번이 위, 시계 방향
 * 나뉜 경계에는 선을 긋는다. 조각은 clip-path 다각형(%), 선은 viewBox 0~100 좌표.
 */

/** 가운데(50,50)에서 각도(0 = 위, 시계 방향) 방향으로 정사각형 가장자리와 만나는 점 */
function edge(angle: number): [number, number] {
  const [dx, dy] = [Math.sin(angle), -Math.cos(angle)]
  const t = 50 / Math.max(Math.abs(dx), Math.abs(dy))
  return [50 + dx * t, 50 + dy * t]
}

/** n조각 부채꼴: 1번 조각이 위 가운데, 시계 방향 */
function fan(n: number): { pieces: string[]; lines: [number, number, number, number][] } {
  const step = (2 * Math.PI) / n
  const corners: [number, number, number][] = [
    [Math.PI / 4, 100, 0],
    [(3 * Math.PI) / 4, 100, 100],
    [(5 * Math.PI) / 4, 0, 100],
    [(7 * Math.PI) / 4, 0, 0]
  ]
  const pieces = Array.from({ length: n }, (_, i) => {
    const [from, to] = [i * step - step / 2, i * step + step / 2]
    // 첫 조각은 각도가 음수부터 시작하므로 모서리 각도를 ±2π로도 본다.
    const inside = corners
      .flatMap(([a, x, y]) => [
        [a - 2 * Math.PI, x, y],
        [a, x, y],
        [a + 2 * Math.PI, x, y]
      ])
      .filter(([a]) => a > from && a < to)
      .sort((p, q) => p[0] - q[0])
      .map(([, x, y]) => [x, y])
    const points = [[50, 50], edge(from), ...inside, edge(to)].map(([x, y]) => `${x}% ${y}%`)
    return `polygon(${points.join(', ')})`
  })
  const lines = Array.from({ length: n }, (_, i): [number, number, number, number] => {
    const [x, y] = edge(i * step - step / 2)
    return [50, 50, x, y]
  })
  return { pieces, lines }
}

const SHAPES: Record<number, { pieces: string[]; lines: [number, number, number, number][] }> = {
  2: {
    pieces: ['polygon(0 0, 100% 100%, 0 100%)', 'polygon(0 0, 100% 0, 100% 100%)'],
    lines: [[0, 0, 100, 100]]
  },
  3: {
    pieces: [
      'polygon(0 0, 100% 0, 50% 50%)',
      'polygon(0 0, 50% 50%, 50% 100%, 0 100%)',
      'polygon(100% 0, 100% 100%, 50% 100%, 50% 50%)'
    ],
    lines: [
      [0, 0, 50, 50],
      [100, 0, 50, 50],
      [50, 50, 50, 100]
    ]
  },
  4: {
    pieces: [
      'polygon(0 0, 100% 0, 50% 50%)',
      'polygon(100% 0, 100% 100%, 50% 50%)',
      'polygon(0 100%, 100% 100%, 50% 50%)',
      'polygon(0 0, 50% 50%, 0 100%)'
    ],
    lines: [
      [0, 0, 100, 100],
      [100, 0, 0, 100]
    ]
  },
  5: fan(5),
  6: fan(6)
}

export function CoreIcon({
  srcs,
  size = 28
}: {
  srcs: (string | null | undefined)[]
  size?: number
}): React.JSX.Element {
  const shape = SHAPES[srcs.length]
  if (!shape || srcs.some((src) => !src)) return <SkillIcon src={srcs.find(Boolean)} />
  const box = { width: size, height: size }
  return (
    <span
      aria-label={`코어 합성 아이콘 ${srcs.length}개`}
      className="relative mx-auto block"
      role="img"
      style={box}
    >
      {srcs.map((src, i) => (
        <img
          alt=""
          className="absolute inset-0 object-contain"
          key={i}
          src={src ?? undefined}
          style={{ ...box, clipPath: shape.pieces[i] }}
        />
      ))}
      <svg aria-hidden="true" className="absolute inset-0" style={box} viewBox="0 0 100 100">
        {shape.lines.map(([x1, y1, x2, y2], i) => (
          <g key={i}>
            <line stroke="rgb(0 0 0 / 0.55)" strokeWidth={7} x1={x1} x2={x2} y1={y1} y2={y2} />
            <line
              stroke="rgb(255 255 255 / 0.9)"
              strokeWidth={3.5}
              x1={x1}
              x2={x2}
              y1={y1}
              y2={y2}
            />
          </g>
        ))}
      </svg>
    </span>
  )
}
