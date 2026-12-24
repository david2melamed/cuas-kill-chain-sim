export function Legend() {
  return (
    <div className="legend">
      <div className="kicker">Legend</div>
      <div className="legend-row"><span className="swatch" style={{ color: '#5B9BD5' }} /> Sensor coverage</div>
      <div className="legend-row"><span className="swatch" style={{ color: '#C8A055' }} /> EW sector</div>
      <div className="legend-row"><span className="swatch" style={{ color: '#4FA89B' }} /> Kinetic envelope</div>
      <div className="legend-row"><span className="swatch" style={{ color: '#D95B43', background: '#D95B43' }} /> RF FPV / OWA</div>
      <div className="legend-row"><span className="swatch" style={{ color: '#A78BFA' }} /> Fiber-optic, EW-immune</div>
      <div className="legend-row"><span className="swatch" style={{ color: '#64748B' }} /> Undetected track</div>
    </div>
  )
}
