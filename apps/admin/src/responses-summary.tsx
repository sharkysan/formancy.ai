import type { ReactElement } from 'react'
import type { QuestionSummary } from '@formancy/core/summary'
import type { VersionSummary } from './api.js'

/**
 * A form's responses together, question by question (0206): how many answered, how many chose
 * each option, a number's range and mean.
 *
 * One version's responses against that version's document, as the server counted them (0223):
 * another version's questions may differ, and counting its answers against these would put them
 * under the wrong question. The pane draws one of these per version (0207).
 */
export function ResponsesSummary({ summary, alone = false }: { summary: VersionSummary; /** No other version has any. */ alone?: boolean }): ReactElement {
  const { version, responses, questions } = summary
  // "14 answered" says no more than the number of responses does, so these are one line at the end.
  const uncounted = questions.filter(({ kind }) => kind === 'answered')
  return (
    <section className="wb-summary" aria-label={`Summary of version ${String(version)}`}>
      {/* Of the only one, that is the number of responses there are, which stands over this. */}
      {alone ? null : (
        <p className="wb-summary-scope">
          {responses === 1 ? '1 response' : `${String(responses)} responses`} to version {version}.
        </p>
      )}
      {questions.map((question) => (question.kind === 'answered' ? null : <Question key={question.field} question={question} />))}
      {uncounted.length === 0 ? null : (
        <p>Answered, with nothing to count: {uncounted.map(({ label, answered }) => `${label} (${String(answered)})`).join(', ')}.</p>
      )}
    </section>
  )
}

function Question({ question }: { question: QuestionSummary }): ReactElement {
  return (
    <div className="wb-summary-question">
      <h3>{question.label}</h3>
      <p className="wb-summary-answered">{question.answered} answered</p>
      {question.kind === 'number' ? (
        <p>
          {/* As every other place a person reads a number says it, in the document's separators (0254). */}
          Lowest {question.said.min}, highest {question.said.max}, mean {question.said.mean}
        </p>
      ) : null}
      {question.kind === 'choices' ? (
        <table className="wb-summary-counts">
          <thead>
            <tr>
              <th scope="col">Option</th>
              <th scope="col">Chosen</th>
              <th scope="col">Of those who answered</th>
            </tr>
          </thead>
          <tbody>
            {question.counts.map((option) => {
              const share = question.answered === 0 ? 0 : Math.round((option.count / question.answered) * 100)
              return (
                <tr key={String(option.value)}>
                  <th scope="row">{option.label}</th>
                  <td>{option.count}</td>
                  <td>
                    <div className="wb-summary-share">
                      {/* The bar repeats the figure beside it, so it is hidden from a screen reader. */}
                      <span className="wb-summary-bar" aria-hidden="true" style={{ inlineSize: `${String(share)}%` }} />
                      <span>{share}%</span>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : null}
    </div>
  )
}
