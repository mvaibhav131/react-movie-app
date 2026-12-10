import { Link, useParams } from 'react-router-dom'
import { HINDI_DUBBED_SLUG, SOUTH_INDIAN } from '../../config/languages'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import PageHeader from '../../components/pageHeader/PageHeader'
import LanguageHub from '../../components/languageHub/LanguageHub'
import PageNotFound from '../404/PageNotFound'

const SOUTH_CODES = SOUTH_INDIAN.map((l) => l.code)

const SouthIndian = () => {
  const { lang } = useParams()
  const dubbed = lang === HINDI_DUBBED_SLUG
  const active = SOUTH_INDIAN.find((l) => l.slug === (lang || 'tamil'))
  useDocumentTitle(dubbed ? 'Hindi Dubbed South Movies' : active ? `${active.label} Movies` : 'South Indian Movies')
  if (!active && !dubbed) return <PageNotFound />

  return (
    <div className="pageBody">
      <PageHeader
        eyebrow="South Indian cinema"
        title={dubbed ? 'Hindi Dubbed Movies' : 'South Indian Movies'}
        intro={
          dubbed
            ? 'Every Tamil, Telugu, Kannada and Malayalam film TMDB lists, newest first, all in one place. TMDB doesn’t say which films are dubbed, so films with a confirmed Hindi dub on an official YouTube channel are tagged “Hindi dub” and have their own tab.'
            : "Tamil, Telugu, Kannada and Malayalam films, grouped by each film's original language. Want Hindi audio? Open the Hindi Dubbed chip."
        }
      >
        <nav className="chipRow" aria-label="South Indian languages">
          {SOUTH_INDIAN.map(({ label, slug }) => (
            <Link key={slug} to={`/south-indian/${slug}`} className={`chip ${slug === active?.slug ? 'isActive' : ''}`} aria-current={slug === active?.slug ? 'page' : undefined}>
              {label}
            </Link>
          ))}
          <Link to={`/south-indian/${HINDI_DUBBED_SLUG}`} className={`chip ${dubbed ? 'isActive' : ''}`} aria-current={dubbed ? 'page' : undefined}>
            Hindi Dubbed
          </Link>
        </nav>
      </PageHeader>
      {dubbed ? <LanguageHub key="dubbed" languages={SOUTH_CODES} label="South Indian" dubbedTab /> : <LanguageHub key={active.code} language={active.code} label={active.label} />}
    </div>
  )
}

export default SouthIndian
