import React, { useState, useRef } from 'react';

export const MC_COLORS = ['#3b5bdb', '#1ec8f5', '#8b5cd6', '#f08c1a'];

function fmtInt(v) {
  return Math.round(Number(v) || 0).toLocaleString('vi-VN');
}

function fmtVal(v, isDec) {
  return isDec ? Number(v || 0).toFixed(1) : fmtInt(v);
}

/**
 * Exact 4-lane stacked SVG chart from Mealcount HTML reference:
 * Each metric gets its own horizontal lane with dashed divider, line, dots, value labels,
 * and shared hover tooltip displaying all 4 metrics.
 */
export function FourLaneChart({
  points = [],
  labels = ['Suất ăn', 'Nhân sự', 'Giờ OT', 'Hiệu suất'],
  small = false,
  height = 220,
  periodPrefix = 'Ngày',
  formatLabel = (v) => v,
  partialNote = 'chưa đủ kỳ',
}) {
  const wrapRef = useRef(null);
  const [hover, setHover] = useState(null); // { idx, x, y }

  if (!points || points.length < 2) {
    return (
      <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-400">
        -
      </div>
    );
  }

  const W = small ? 320 : 680;
  const H = height;
  const n = points.length;
  const pl = 10;
  const pr = 14;
  const pb = small ? 13 : 16;
  const lh = (H - pb) / 4;
  const lab = small ? 9 : 11;
  const fs = small ? 8.5 : 10;
  const step = Math.max(1, Math.ceil(n / (small ? 5 : 8)));

  const X = (i) => pl + (i * (W - pl - pr)) / Math.max(1, n - 1);

  const series = [
    { key: 'meals', isDec: false, color: MC_COLORS[0], values: points.map((p) => Number(p.meals) || 0) },
    { key: 'headcount', isDec: false, color: MC_COLORS[1], values: points.map((p) => Number(p.headcount) || 0) },
    { key: 'otHours', isDec: false, color: MC_COLORS[2], values: points.map((p) => Number(p.otHours) || 0) },
    { key: 'efficiency', isDec: true, color: MC_COLORS[3], values: points.map((p) => Number(p.efficiency) || 0) },
  ];

  function handleMouseMove(e) {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const ratio = (relX - (pl / W) * rect.width) / (((W - pl - pr) / W) * rect.width);
    const idx = Math.max(0, Math.min(n - 1, Math.round(ratio * (n - 1))));
    setHover({
      idx,
      clientX: e.clientX,
      clientY: e.clientY,
    });
  }

  const activePt = hover ? points[hover.idx] : null;

  return (
    <div
      ref={wrapRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHover(null)}
      className="relative w-full h-full select-none"
      style={{ minHeight: height }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-full block">
        {series.map((s, k) => {
          const top = k * lh + lab + (small ? 2 : 4);
          const bot = (k + 1) * lh - 4;
          const mx = Math.max(...s.values);
          const mn = Math.min(...s.values);
          const r = mx - mn || 1;
          const Y = (v) => bot - ((v - mn) / r) * (bot - top);
          const polyPts = s.values.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');

          return (
            <g key={s.key}>
              <polyline
                fill="none"
                stroke={s.color}
                strokeWidth={small ? 1.6 : 2.1}
                points={polyPts}
              />
              {s.values.map((v, i) => {
                const cx = X(i);
                const cy = Y(v);
                const showLabel = (n - 1 - i) % step === 0;
                return (
                  <g key={i}>
                    <circle cx={cx} cy={cy} r={small ? 1.8 : 2.5} fill={s.color} />
                    {showLabel && (
                      <text
                        x={Math.min(W - 18, Math.max(18, cx))}
                        y={cy - 4}
                        fontSize={fs}
                        fontWeight="600"
                        fill={s.color}
                        textAnchor="middle"
                      >
                        {fmtVal(v, s.isDec)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}

        {/* Hover vertical guide */}
        {hover && (
          <line
            x1={X(hover.idx)}
            x2={X(hover.idx)}
            y1={0}
            y2={H - pb}
            stroke="#94a3b8"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}

        {/* X-axis date labels */}
        {points.map((p, i) => {
          if ((n - 1 - i) % step !== 0) return null;
          return (
            <text
              key={i}
              x={Math.min(W - 16, Math.max(16, X(i)))}
              y={H - 2}
              fontSize={small ? 8 : 9.5}
              fill="#7a85a3"
              textAnchor="middle"
            >
              {formatLabel(p.label)}
            </text>
          );
        })}
      </svg>

      {/* Fixed dark navy tooltip matching HTML #tip */}
      {hover && activePt && (
        <div
          className="fixed z-50 pointer-events-none bg-[#1b2547] text-white rounded-md px-2.5 py-1.5 text-[11px] leading-relaxed shadow-lg"
          style={{
            left: Math.min(window.innerWidth - 220, hover.clientX + 12),
            top: Math.min(window.innerHeight - 135, hover.clientY + 12),
          }}
        >
          <div className="font-bold border-b border-white/15 pb-0.5 mb-0.5">
            {periodPrefix ? `${periodPrefix} ` : ''}{formatLabel(activePt.label)}
            {activePt.isPartial ? ` (${partialNote})` : ''}
          </div>
          {series.map((s, k) => (
            <div key={s.key} className="flex items-center justify-between gap-3">
              <span>
                <span style={{ color: s.color, filter: 'brightness(1.35)' }}>●</span> {labels[k]}:
              </span>
              <b className="tabular-nums">{fmtVal(s.values[hover.idx], s.isDec)}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Exact 3-lane stacked monthly SVG chart from Tab 2 Section 6 (lanesN in HTML)
 */
export function ThreeLaneMonthlyChart({
  points = [],
  labels = ['Nhân sự TB ngày thường', 'Tổng giờ OT', 'Hiệu suất / người'],
  height = 220,
  formatLabel = (v) => v,
  partialNote = 'chưa đủ kỳ',
}) {
  const wrapRef = useRef(null);
  const [hover, setHover] = useState(null);

  if (!points || points.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
        -
      </div>
    );
  }

  const W = 540;
  const H = height;
  const n = points.length;
  const pl = 18;
  const pr = 22;
  const pb = 18;
  const lh = (H - pb) / 3;
  const X = (i) => pl + (i * (W - pl - pr)) / Math.max(1, n - 1);

  const series = [
    { key: 'headcount', isDec: false, color: MC_COLORS[1], values: points.map((p) => Number(p.headcount) || 0) },
    { key: 'otHours', isDec: false, color: MC_COLORS[2], values: points.map((p) => Number(p.otHours) || 0) },
    { key: 'efficiency', isDec: true, color: MC_COLORS[3], values: points.map((p) => Number(p.efficiency) || 0) },
  ];

  function handleMouseMove(e) {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const ratio = (relX - (pl / W) * rect.width) / (((W - pl - pr) / W) * rect.width);
    const idx = Math.max(0, Math.min(n - 1, Math.round(ratio * Math.max(1, n - 1))));
    setHover({ idx, clientX: e.clientX, clientY: e.clientY });
  }

  const activePt = hover ? points[hover.idx] : null;

  return (
    <div
      ref={wrapRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHover(null)}
      className="relative w-full h-full select-none"
      style={{ minHeight: height }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-full block">
        {series.map((s, k) => {
          const top = k * lh + 20;
          const bot = (k + 1) * lh - 6;
          const mx = Math.max(...s.values);
          const mn = Math.min(...s.values);
          const r = mx - mn || 1;
          const Y = (v) => bot - ((v - mn) / r) * (bot - top);
          const polyPts = s.values.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');

          return (
            <g key={s.key}>
              <text x={4} y={k * lh + 11} fontSize="10" fontWeight="700" fill={s.color}>
                {labels[k]}
              </text>
              <polyline fill="none" stroke={s.color} strokeWidth="2.2" points={polyPts} />
              {s.values.map((v, i) => {
                const cx = X(i);
                const cy = Y(v);
                return (
                  <g key={i}>
                    <circle cx={cx} cy={cy} r="2.8" fill={s.color} />
                    <text
                      x={Math.min(W - 20, Math.max(20, cx))}
                      y={cy - 6}
                      fontSize="9.5"
                      fontWeight="700"
                      fill={s.color}
                      textAnchor="middle"
                    >
                      {fmtVal(v, s.isDec)}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}

        {points.map((p, i) => (
          <text
            key={i}
            x={X(i)}
            y={H - 3}
            fontSize="9.5"
            fill="#7a85a3"
            textAnchor="middle"
          >
            {formatLabel(p.label)}
          </text>
        ))}
      </svg>

      {hover && activePt && (
        <div
          className="fixed z-50 pointer-events-none bg-[#1b2547] text-white rounded-md px-2.5 py-1.5 text-[11px] leading-relaxed shadow-lg"
          style={{
            left: Math.min(window.innerWidth - 220, hover.clientX + 12),
            top: Math.min(window.innerHeight - 115, hover.clientY + 12),
          }}
        >
          <div className="font-bold border-b border-white/15 pb-0.5 mb-0.5">
            {formatLabel(activePt.label)}
            {(activePt.isPartial || activePt.isForecast) ? ` (${partialNote})` : ''}
          </div>
          {series.map((s, k) => (
            <div key={s.key} className="flex items-center justify-between gap-3">
              <span>
                <span style={{ color: s.color, filter: 'brightness(1.35)' }}>●</span> {labels[k]}:
              </span>
              <b className="tabular-nums">{fmtVal(s.values[hover.idx], s.isDec)}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Tiny 70x18 SVG sparkline for Table 6 and Table 8 */
export function TinySparkline({ values = [], color = '#3b5bdb' }) {
  if (!values || values.length < 2) return <span className="text-slate-300">-</span>;
  const nums = values.map((v) => Number(v) || 0);
  const mx = Math.max(...nums);
  const mn = Math.min(...nums);
  const r = mx - mn || 1;
  const pts = nums
    .map((v, i) => `${((i * 68) / (nums.length - 1) + 1).toFixed(1)},${(16 - ((v - mn) / r) * 14).toFixed(1)}`)
    .join(' ');
  return (
    <svg width="70" height="18" className="inline-block align-middle overflow-visible">
      <polyline fill="none" stroke={color} strokeWidth="1.5" points={pts} />
    </svg>
  );
}
