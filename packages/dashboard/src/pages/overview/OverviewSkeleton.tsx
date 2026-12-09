export function OverviewSkeleton(): React.ReactElement {
  return (
    <div className="overview" aria-busy="true" aria-label="Loading overview">
      <div className="overview__kpis">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="kpi kpi--skeleton">
            <span className="skeleton skeleton--label" />
            <span className="skeleton skeleton--value" />
            <span className="skeleton skeleton--line" />
            <span className="skeleton skeleton--spark" />
          </div>
        ))}
      </div>
      <div className="overview__row">
        <div className="overview__half">
          <div className="card">
            <div className="card__header">
              <span className="skeleton skeleton--title" />
            </div>
            <div className="card__body">
              <span className="skeleton skeleton--chart" />
            </div>
          </div>
        </div>
        <div className="overview__half">
          <div className="card">
            <div className="card__header">
              <span className="skeleton skeleton--title" />
            </div>
            <div className="card__body overview-skeleton__rows">
              {Array.from({ length: 5 }, (_, index) => (
                <span key={index} className="skeleton skeleton--row" />
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="overview__row">
        <div className="overview__half">
          <div className="card">
            <div className="card__header">
              <span className="skeleton skeleton--title" />
            </div>
            <div className="card__body overview-skeleton__rows">
              {Array.from({ length: 5 }, (_, index) => (
                <span key={index} className="skeleton skeleton--row" />
              ))}
            </div>
          </div>
        </div>
        <div className="overview__half">
          <div className="card">
            <div className="card__header">
              <span className="skeleton skeleton--title" />
            </div>
            <div className="card__body overview-skeleton__rows">
              {Array.from({ length: 5 }, (_, index) => (
                <span key={index} className="skeleton skeleton--row" />
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="overview__full">
        <div className="card">
          <div className="card__header">
            <span className="skeleton skeleton--title" />
          </div>
          <div className="card__body overview-skeleton__rows">
            {Array.from({ length: 6 }, (_, index) => (
              <span key={index} className="skeleton skeleton--row" />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
