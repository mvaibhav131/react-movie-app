import useDocumentTitle from '../../hooks/useDocumentTitle'
import PageHeader from '../../components/pageHeader/PageHeader'
import LanguageHub from '../../components/languageHub/LanguageHub'

/** English-language films, listed under the original language TMDB gives them. */
const Hollywood = () => {
  useDocumentTitle('Hollywood Movies')
  return (
    <div className="pageBody">
      <PageHeader
        eyebrow="Hollywood"
        title="Hollywood Movies"
        intro="English-language films, including Spider-Man and the other big Hollywood releases. Open a film to pick its audio language where more than one is available, or use Has Hindi dub for the ones that play here in Hindi."
      />
      <LanguageHub language="en" label="Hollywood" freeTab dubTab focus />
    </div>
  )
}

export default Hollywood
