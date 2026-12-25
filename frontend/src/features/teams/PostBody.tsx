import { linkParts } from '@/lib/text'
import { bodyBlocks } from './data/rules'
import s from './teams.module.css'

/** 글 본문. '- ' 로 시작하는 줄은 목록으로 보인다. links 면 본문의 https:// 주소를 새 창 링크로 만든다 */
export function PostBody({ content, links = false }: { content: string; links?: boolean }) {
  const line = (text: string) =>
    links
      ? linkParts(text).map((x, i) =>
          x.link ? (
            <a key={i} className="link-text" href={x.text} target="_blank" rel="noreferrer nofollow">
              {x.text}
              <span className="visually-hidden"> (새 창)</span>
            </a>
          ) : (
            x.text
          ),
        )
      : text
  return (
    <div className={s.body}>
      {bodyBlocks(content).map((b, i) =>
        b.kind === 'ul' ? (
          <ul key={i} data-gap={b.gap || undefined}>
            {b.lines.map((text, j) => (
              <li key={j}>{line(text)}</li>
            ))}
          </ul>
        ) : (
          <p key={i} data-gap={b.gap || undefined}>
            {line(b.lines.join('\n'))}
          </p>
        ),
      )}
    </div>
  )
}
