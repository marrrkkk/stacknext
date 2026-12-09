/**
 * The word-highlight moment splits this heading into `.mo-w > .mo-i` spans after
 * hydration, so the server keeps the plain heading and the no-script state stays
 * readable. `suppressHydrationWarning` covers that post-hydration split.
 */
export function StatementText(): React.ReactElement {
  return (
    <h2
      className="mo-wh__text statement__text"
      id="statement-title"
      suppressHydrationWarning
    >
      Local <strong>findings</strong> not root causes.
    </h2>
  )
}
