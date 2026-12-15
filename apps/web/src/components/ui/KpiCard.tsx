export function KpiCard({
  label,
  value,
  note,
  onClick,
}: {
  label: string;
  value: string | number;
  note?: string;
  onClick?: () => void;
}) {
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rq-card rq-card--interactive"
        style={{ textAlign: "left", cursor: "pointer", width: "100%" }}
      >
        <p className="rq-kpi-label">{label}</p>
        <p className="rq-kpi-value rq-num">{value}</p>
        {note ? <p className="rq-kpi-note">{note}</p> : null}
      </button>
    );
  }

  return (
    <div className="rq-card">
      <p className="rq-kpi-label">{label}</p>
      <p className="rq-kpi-value rq-num">{value}</p>
      {note ? <p className="rq-kpi-note">{note}</p> : null}
    </div>
  );
}
