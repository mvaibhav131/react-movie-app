/** Runs for each innings: "312" when all out, "101/2" otherwise, with the overs in small type. */
const InningsScore = ({ innings }) => (
  <>
    {innings.map((inning, index) => (
      <span key={index} className="inningsScore">
        {index > 0 && <span aria-hidden="true"> &amp; </span>}
        <strong>
          {inning.r}
          {inning.w != null && inning.w < 10 ? `/${inning.w}` : ''}
        </strong>
        {inning.o != null && <small> ({inning.o} ov)</small>}
      </span>
    ))}
  </>
)

export default InningsScore
