import * as React from "react"
import { PORTAL_TARGETS } from "../config/portalTarget"

export function computeSimulatedRisk(dpd: number, missedEmis: number) {
  const clampedDpd = Math.min(180, Math.max(1, dpd))
  const clampedEmis = Math.min(8, Math.max(0, missedEmis))
  const risk = Math.min(99, Math.max(5, Math.round(clampedDpd * 0.45 + clampedEmis * 12)))
  const isDefault = clampedEmis >= 3
  const channel: "field" | "digital" = risk >= 60 ? "field" : "digital"
  const band: "high" | "medium" | "low" = risk >= 70 ? "high" : risk >= 45 ? "medium" : "low"
  return { risk, isDefault, channel, band, dpd: clampedDpd, missedEmis: clampedEmis }
}

const PRESETS = [
  { label: "Early Self-Cure · 14d", dpd: 14, missedEmis: 0 },
  { label: "Threshold Edge · 60d", dpd: 60, missedEmis: 2 },
  { label: "High-Risk Default · 95d", dpd: 95, missedEmis: 3 },
] as const

export function EscalationMeterSection({ portalUrl = PORTAL_TARGETS.baseUrl }: { portalUrl?: string }) {
  const [dpd, setDpd] = React.useState(24)
  const [missedEmis, setMissedEmis] = React.useState(1)
  const metrics = React.useMemo(() => computeSimulatedRisk(dpd, missedEmis), [dpd, missedEmis])

  const dpdFill = `${((dpd - 1) / 149) * 100}%`
  const emisFill = `${(missedEmis / 6) * 100}%`
  const dpdPts = Math.round(metrics.dpd * 0.45)
  const emisPts = metrics.missedEmis * 12

  const barColor =
    metrics.risk >= 70
      ? "var(--ttl-bad, #b43c32)"
      : metrics.risk >= 60
        ? "var(--ttl-warn, #a8642e)"
        : metrics.risk >= 45
          ? "var(--ttl-gold, #8a6d3b)"
          : "var(--ttl-good, #236645)"

  const channelBg =
    metrics.channel === "field"
      ? "color-mix(in srgb, var(--ttl-warn, #a8642e) 14%, transparent)"
      : "color-mix(in srgb, var(--ttl-good, #236645) 13%, transparent)"
  const channelFg =
    metrics.channel === "field" ? "var(--ttl-warn, #a8642e)" : "var(--ttl-good, #236645)"
  const channelBorder =
    metrics.channel === "field"
      ? "color-mix(in srgb, var(--ttl-warn, #a8642e) 32%, transparent)"
      : "color-mix(in srgb, var(--ttl-good, #236645) 28%, transparent)"

  return (
    <section
      aria-labelledby="relay-meter-title"
      style={{
        background: "var(--ttl-paper, #ffffff)",
        border: "1px solid var(--ttl-rule, #e2e0d6)",
        borderRadius: "16px",
        padding: "1.65rem 1.75rem",
        display: "grid",
        gap: "1.25rem",
        boxShadow: "0 1px 0 rgba(255,255,255,.75) inset, 0 18px 40px -30px rgba(16,41,45,.28)",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "1rem",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "grid", gap: "0.3rem" }}>
          <span
            style={{
              fontSize: "0.72rem",
              fontWeight: 600,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "var(--ttl-gold, #726321)",
            }}
          >
            Relay Spine · Threshold Simulator
          </span>
          <h3
            id="relay-meter-title"
            style={{
              margin: 0,
              fontSize: "1.3rem",
              fontWeight: 500,
              letterSpacing: "-0.025em",
              color: "var(--ttl-ink, #10292d)",
            }}
          >
            Drag DPD &amp; Missed EMIs to inspect live channel routing
          </h3>
        </div>

        <a
          href={`${portalUrl}/login`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.35rem",
            padding: "0.55rem 1rem",
            borderRadius: "999px",
            background: "var(--ttl-accent, #0f3238)",
            color: "var(--ttl-accent-ink, #ffffff)",
            fontSize: "0.82rem",
            fontWeight: 500,
            textDecoration: "none",
            boxShadow: "0 1px 0 rgba(255,255,255,.14) inset",
          }}
        >
          Inspect in Staff Portal →
        </a>
      </div>

      {/* Quick Scenario Presets */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
        {PRESETS.map((preset) => {
          const active = dpd === preset.dpd && missedEmis === preset.missedEmis
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setDpd(preset.dpd)
                setMissedEmis(preset.missedEmis)
              }}
              aria-pressed={active}
              style={{
                padding: "0.3rem 0.7rem",
                borderRadius: "999px",
                fontSize: "0.75rem",
                fontWeight: 500,
                cursor: "pointer",
                border: active
                  ? "1px solid var(--ttl-ink, #10292d)"
                  : "1px solid var(--ttl-rule, #e2e0d6)",
                background: active ? "var(--ttl-ink, #10292d)" : "var(--ttl-page, #f5f4ee)",
                color: active ? "var(--ttl-accent-ink, #ffffff)" : "var(--ttl-ink, #10292d)",
                transition: "background .15s ease, color .15s ease, border-color .15s ease",
              }}
            >
              {preset.label}
            </button>
          )
        })}
      </div>

      {/* Branded Sliders */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "1.25rem",
          padding: "1rem 1.15rem",
          borderRadius: "12px",
          background: "var(--ttl-page, #f5f4ee)",
          border: "1px solid var(--ttl-rule, #e2e0d6)",
        }}
      >
        <label style={{ display: "grid", gap: "0.65rem", fontSize: "0.84rem", color: "var(--ttl-ink, #10292d)" }}>
          <span style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontWeight: 500 }}>Days Past Due (DPD)</span>
            <strong
              className="rq-tabular"
              style={{
                fontFamily: "var(--font-geist-mono, monospace)",
                fontSize: "0.95rem",
                color: "var(--ttl-ink, #10292d)",
              }}
            >
              {metrics.dpd}d
            </strong>
          </span>
          <input
            aria-label="Days Past Due"
            type="range"
            min={1}
            max={150}
            value={dpd}
            onChange={(e) => setDpd(Number(e.target.value))}
            className="ttl-range ttl-range-lg"
            style={{ "--ttl-fill": dpdFill } as React.CSSProperties}
          />
          <span style={{ display: "flex", justifyContent: "space-between", fontSize: "0.7rem", color: "var(--ttl-muted, #66726f)" }}>
            <span>1d</span>
            <span>60d</span>
            <span>150d</span>
          </span>
        </label>

        <label style={{ display: "grid", gap: "0.65rem", fontSize: "0.84rem", color: "var(--ttl-ink, #10292d)" }}>
          <span style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontWeight: 500 }}>Missed EMIs</span>
            <strong
              className="rq-tabular"
              style={{
                fontFamily: "var(--font-geist-mono, monospace)",
                fontSize: "0.95rem",
                color: metrics.isDefault ? "var(--ttl-bad, #b43c32)" : "var(--ttl-ink, #10292d)",
              }}
            >
              {metrics.missedEmis} {metrics.missedEmis === 1 ? "EMI" : "EMIs"}
            </strong>
          </span>
          <input
            aria-label="Missed EMIs"
            type="range"
            min={0}
            max={6}
            value={missedEmis}
            onChange={(e) => setMissedEmis(Number(e.target.value))}
            className="ttl-range ttl-range-lg"
            style={{ "--ttl-fill": emisFill } as React.CSSProperties}
          />
          <span style={{ display: "flex", justifyContent: "space-between", fontSize: "0.7rem", color: "var(--ttl-muted, #66726f)" }}>
            <span>0</span>
            <span>3 (Default)</span>
            <span>6</span>
          </span>
        </label>
      </div>

      {/* Live Risk Gauge Bar with 60pt Threshold Marker */}
      <div style={{ display: "grid", gap: "0.45rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.72rem", color: "var(--ttl-muted, #66726f)" }}>
          <span style={{ fontWeight: 500, letterSpacing: "0.04em", textTransform: "uppercase" }}>
            Live Policy Gauge
          </span>
          <span className="rq-tabular" style={{ fontFamily: "var(--font-geist-mono, monospace)", color: "var(--ttl-gold, #726321)", fontWeight: 600 }}>
            60 pt escalation line
          </span>
        </div>
        <div
          style={{
            position: "relative",
            height: "10px",
            borderRadius: "999px",
            background: "color-mix(in srgb, var(--ttl-rule, #e2e0d6) 75%, transparent)",
            overflow: "visible",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${metrics.risk}%`,
              borderRadius: "999px",
              background: barColor,
              transition: "width .22s cubic-bezier(.22,1,.36,1), background-color .22s ease",
            }}
          />
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "60%",
              top: "-4px",
              bottom: "-4px",
              width: "2px",
              borderRadius: "1px",
              background: "var(--ttl-ink, #10292d)",
              opacity: 0.72,
            }}
          />
        </div>
      </div>

      {/* Readouts */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
          gap: "1rem",
          paddingTop: "1rem",
          borderTop: "1px solid var(--ttl-rule, #e2e0d6)",
        }}
      >
        <div>
          <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--ttl-muted, #66726f)" }}>
            Dynamic Risk Score
          </div>
          <div
            className="rq-tabular"
            style={{
              marginTop: "0.25rem",
              fontSize: "1.9rem",
              lineHeight: 1.1,
              fontWeight: 600,
              color: "var(--ttl-ink, #10292d)",
            }}
          >
            {metrics.risk}{" "}
            <small style={{ fontSize: "0.82rem", fontWeight: 500, color: "var(--ttl-muted, #66726f)" }}>
              / 100 · {metrics.band}
            </small>
          </div>
        </div>

        <div>
          <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--ttl-muted, #66726f)" }}>
            Routed Channel (≥60 Rule)
          </div>
          <div
            data-testid="escalation-channel"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.4rem",
              marginTop: "0.4rem",
              padding: "0.32rem 0.72rem",
              borderRadius: "999px",
              fontSize: "0.8rem",
              fontWeight: 600,
              background: channelBg,
              color: channelFg,
              border: `1px solid ${channelBorder}`,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "999px",
                background: channelFg,
              }}
            />
            {metrics.channel === "field"
              ? "Field Agent Worklist (Pin-Code)"
              : "Digital Self-Cure (08:00–19:00 IST Safe)"}
          </div>
        </div>

        <div>
          <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--ttl-muted, #66726f)" }}>
            Default Flag (≥3 EMIs)
          </div>
          <div
            data-testid="escalation-default-flag"
            style={{
              marginTop: "0.42rem",
              fontSize: "0.88rem",
              fontWeight: 600,
              color: metrics.isDefault ? "var(--ttl-bad, #b43c32)" : "var(--ttl-good, #236645)",
            }}
          >
            {metrics.isDefault ? "Default Flagged (config.default_missed_emis)" : "Non-Default Watch"}
          </div>
        </div>
      </div>

      {/* Factor Breakdown Strip */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", fontSize: "0.76rem", color: "var(--ttl-ink, #10292d)" }}>
        <span
          className="rq-tabular"
          style={{
            padding: "0.28rem 0.65rem",
            borderRadius: "6px",
            background: "var(--ttl-page, #f5f4ee)",
            border: "1px solid var(--ttl-rule, #e2e0d6)",
            fontFamily: "var(--font-geist-mono, monospace)",
          }}
        >
          DPD Velocity +{dpdPts} pts
        </span>
        <span
          className="rq-tabular"
          style={{
            padding: "0.28rem 0.65rem",
            borderRadius: "6px",
            background: "var(--ttl-page, #f5f4ee)",
            border: "1px solid var(--ttl-rule, #e2e0d6)",
            fontFamily: "var(--font-geist-mono, monospace)",
          }}
        >
          Missed EMIs +{emisPts} pts
        </span>
        <span
          className="rq-tabular"
          style={{
            padding: "0.28rem 0.65rem",
            borderRadius: "6px",
            background: "color-mix(in srgb, var(--ttl-gold, #8a6d3b) 10%, var(--ttl-page, #f5f4ee))",
            border: "1px solid color-mix(in srgb, var(--ttl-gold, #8a6d3b) 28%, var(--ttl-rule, #e2e0d6))",
            color: "var(--ttl-gold, #726321)",
            fontFamily: "var(--font-geist-mono, monospace)",
            fontWeight: 600,
          }}
        >
          Policy Threshold: 60 pts
        </span>
      </div>
    </section>
  )
}
