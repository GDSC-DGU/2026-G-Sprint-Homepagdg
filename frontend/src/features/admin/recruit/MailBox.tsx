import { previewLines, type Line, type Piece } from './mailText'
import s from './setup.module.css'

const Pieces = ({ pieces }: { pieces: readonly Piece[] }) =>
  pieces.map((p, i) => {
    const text = p.mark ? <mark data-mark={p.mark}>{p.text}</mark> : p.text
    return p.bold ? <b key={i}>{text}</b> : <span key={i}>{text}</span>
  })

/** 이어진 목록 줄은 한 묶음으로 */
function blocksOf(lines: readonly Line[]): (Line | Line[])[] {
  const blocks: (Line | Line[])[] = []
  for (const line of lines) {
    const last = blocks.at(-1)
    if (!line.item) blocks.push(line)
    else if (Array.isArray(last)) last.push(line)
    else blocks.push([line])
  }
  return blocks
}

/**
 * 받는 사람이 볼 메일 상자: 굵게와 목록을 바꿔 보여 준다.
 * values 를 주면 '{이름}' 을 그 값으로 바꾸고 회색으로 표시한다 (메일 문구 화면). 이미 값을 채운 글이면 비운다 (결과 메일 보내기).
 */
export function MailBox({ subject, body, to, values = null }: { subject: string; body: string; to?: string; values?: Readonly<Record<string, string>> | null }) {
  return (
    <div className={s.mailBox}>
      <div className={s.mailHead}>
        <p>
          <b>
            <Pieces pieces={previewLines(subject, values)[0].pieces} />
          </b>
        </p>
        {to && <p className={s.mailTo}>받는 사람 {to}</p>}
      </div>
      <div className={s.mailText}>
        {blocksOf(previewLines(body, values)).map((b, i) =>
          Array.isArray(b) ? (
            <ul key={i}>
              {b.map((line, j) => (
                <li key={j}>
                  <Pieces pieces={line.pieces} />
                </li>
              ))}
            </ul>
          ) : (
            <p key={i}>
              <Pieces pieces={b.pieces} />
            </p>
          ),
        )}
      </div>
    </div>
  )
}
