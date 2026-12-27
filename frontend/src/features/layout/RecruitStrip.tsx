import { Link, useLocation } from 'react-router-dom'
import { Chevron } from '@/features/common/Glyphs'
import { useRecruitStatus } from '@/hooks/useRecruitStatus'
import { useToday } from '@/hooks/useToday'
import s from './recruitStrip.module.css'
import { stripText } from './stripText'

/** 모집 중일 때만 머리말 위에 나오는 한 줄 (지원하기 · 지원서 화면 제외). 누르면 지원하기로 간다. 내려가면 머리말만 남는다 */
export function RecruitStrip() {
  const { pathname } = useLocation()
  const text = stripText(useRecruitStatus(useToday()))
  if (!text || pathname.startsWith('/recruits')) return null
  return (
    <Link className={s.strip} to="/recruits">
      {text}
      <Chevron />
    </Link>
  )
}
