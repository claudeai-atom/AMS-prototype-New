import { MapPin, Search, Star, Trash2 } from 'lucide-react';
import { useMemo, useState, type MouseEvent } from 'react';
import { BODY_AREAS_FINE, BODY_SIDES, isPairedBodyArea } from '../../lib/caseRules';
import { cn } from '../../lib/utils';
import type {
  BodyArea,
  BodyAreaFine,
  BodyMapPin,
  BodySide,
  CaseInjuryItem,
} from '../../types/ams';

interface SvgRegion {
  id: string;
  area: BodyAreaFine;
  view: 'front' | 'back';
  sideHint?: BodySide;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

// ViewBox 0 0 200 350.
// Anatomical orientation:
// - Front view: viewer-left (x < 100) is athlete's Right; viewer-right (x > 100) is athlete's Left.
// - Back view: viewer-left (x < 100) is athlete's Left; viewer-right (x > 100) is athlete's Right.
const SVG_REGIONS: SvgRegion[] = [
  // FRONT VIEW
  { id: 'f-head', area: 'Head', view: 'front', sideHint: 'Midline', x: 78, y: 10, w: 44, h: 32, label: 'Head' },
  { id: 'f-neck', area: 'Neck', view: 'front', sideHint: 'Midline', x: 86, y: 42, w: 28, h: 14, label: 'Neck' },
  { id: 'f-sh-r', area: 'Shoulder', view: 'front', sideHint: 'Right', x: 48, y: 56, w: 24, h: 22, label: 'Right Shoulder' },
  { id: 'f-sh-l', area: 'Shoulder', view: 'front', sideHint: 'Left', x: 128, y: 56, w: 24, h: 22, label: 'Left Shoulder' },
  { id: 'f-chest', area: 'Chest', view: 'front', sideHint: 'Midline', x: 72, y: 58, w: 56, h: 38, label: 'Chest' },
  { id: 'f-abd', area: 'Abdomen', view: 'front', sideHint: 'Midline', x: 72, y: 98, w: 56, h: 36, label: 'Abdomen' },
  { id: 'f-ua-r', area: 'Upper arm', view: 'front', sideHint: 'Right', x: 34, y: 76, w: 22, h: 32, label: 'Right Upper arm' },
  { id: 'f-ua-l', area: 'Upper arm', view: 'front', sideHint: 'Left', x: 144, y: 76, w: 22, h: 32, label: 'Left Upper arm' },
  { id: 'f-el-r', area: 'Elbow', view: 'front', sideHint: 'Right', x: 32, y: 108, w: 22, h: 18, label: 'Right Elbow' },
  { id: 'f-el-l', area: 'Elbow', view: 'front', sideHint: 'Left', x: 146, y: 108, w: 22, h: 18, label: 'Left Elbow' },
  { id: 'f-fa-r', area: 'Forearm', view: 'front', sideHint: 'Right', x: 30, y: 126, w: 22, h: 26, label: 'Right Forearm' },
  { id: 'f-fa-l', area: 'Forearm', view: 'front', sideHint: 'Left', x: 148, y: 126, w: 22, h: 26, label: 'Left Forearm' },
  { id: 'f-wr-r', area: 'Wrist', view: 'front', sideHint: 'Right', x: 28, y: 152, w: 22, h: 14, label: 'Right Wrist' },
  { id: 'f-wr-l', area: 'Wrist', view: 'front', sideHint: 'Left', x: 150, y: 152, w: 22, h: 14, label: 'Left Wrist' },
  { id: 'f-ha-r', area: 'Hand', view: 'front', sideHint: 'Right', x: 26, y: 166, w: 24, h: 24, label: 'Right Hand' },
  { id: 'f-ha-l', area: 'Hand', view: 'front', sideHint: 'Left', x: 150, y: 166, w: 24, h: 24, label: 'Left Hand' },
  { id: 'f-hip-r', area: 'Hip or groin', view: 'front', sideHint: 'Right', x: 66, y: 140, w: 34, h: 28, label: 'Right Hip or groin' },
  { id: 'f-hip-l', area: 'Hip or groin', view: 'front', sideHint: 'Left', x: 100, y: 140, w: 34, h: 28, label: 'Left Hip or groin' },
  { id: 'f-th-r', area: 'Thigh', view: 'front', sideHint: 'Right', x: 64, y: 170, w: 34, h: 52, label: 'Right Thigh' },
  { id: 'f-th-l', area: 'Thigh', view: 'front', sideHint: 'Left', x: 102, y: 170, w: 34, h: 52, label: 'Left Thigh' },
  { id: 'f-kn-r', area: 'Knee', view: 'front', sideHint: 'Right', x: 66, y: 224, w: 32, h: 26, label: 'Right Knee' },
  { id: 'f-kn-l', area: 'Knee', view: 'front', sideHint: 'Left', x: 102, y: 224, w: 32, h: 26, label: 'Left Knee' },
  { id: 'f-ll-r', area: 'Lower leg', view: 'front', sideHint: 'Right', x: 66, y: 252, w: 32, h: 48, label: 'Right Lower leg' },
  { id: 'f-ll-l', area: 'Lower leg', view: 'front', sideHint: 'Left', x: 102, y: 252, w: 32, h: 48, label: 'Left Lower leg' },
  { id: 'f-an-r', area: 'Ankle', view: 'front', sideHint: 'Right', x: 66, y: 300, w: 32, h: 18, label: 'Right Ankle' },
  { id: 'f-an-l', area: 'Ankle', view: 'front', sideHint: 'Left', x: 102, y: 300, w: 32, h: 18, label: 'Left Ankle' },
  { id: 'f-ft-r', area: 'Foot', view: 'front', sideHint: 'Right', x: 62, y: 318, w: 36, h: 22, label: 'Right Foot' },
  { id: 'f-ft-l', area: 'Foot', view: 'front', sideHint: 'Left', x: 102, y: 318, w: 36, h: 22, label: 'Left Foot' },

  // BACK VIEW
  { id: 'b-head', area: 'Head', view: 'back', sideHint: 'Midline', x: 78, y: 10, w: 44, h: 32, label: 'Head (Back)' },
  { id: 'b-neck', area: 'Neck', view: 'back', sideHint: 'Midline', x: 86, y: 42, w: 28, h: 14, label: 'Neck (Back)' },
  { id: 'b-sh-l', area: 'Shoulder', view: 'back', sideHint: 'Left', x: 48, y: 56, w: 24, h: 22, label: 'Left Shoulder (Back)' },
  { id: 'b-sh-r', area: 'Shoulder', view: 'back', sideHint: 'Right', x: 128, y: 56, w: 24, h: 22, label: 'Right Shoulder (Back)' },
  { id: 'b-ub', area: 'Upper back', view: 'back', sideHint: 'Midline', x: 72, y: 58, w: 56, h: 46, label: 'Upper back' },
  { id: 'b-lb', area: 'Lower back or pelvis', view: 'back', sideHint: 'Midline', x: 68, y: 106, w: 64, h: 52, label: 'Lower back or pelvis' },
  { id: 'b-ua-l', area: 'Upper arm', view: 'back', sideHint: 'Left', x: 34, y: 76, w: 22, h: 32, label: 'Left Upper arm (Back)' },
  { id: 'b-ua-r', area: 'Upper arm', view: 'back', sideHint: 'Right', x: 144, y: 76, w: 22, h: 32, label: 'Right Upper arm (Back)' },
  { id: 'b-el-l', area: 'Elbow', view: 'back', sideHint: 'Left', x: 32, y: 108, w: 22, h: 18, label: 'Left Elbow (Back)' },
  { id: 'b-el-r', area: 'Elbow', view: 'back', sideHint: 'Right', x: 146, y: 108, w: 22, h: 18, label: 'Right Elbow (Back)' },
  { id: 'b-fa-l', area: 'Forearm', view: 'back', sideHint: 'Left', x: 30, y: 126, w: 22, h: 26, label: 'Left Forearm (Back)' },
  { id: 'b-fa-r', area: 'Forearm', view: 'back', sideHint: 'Right', x: 148, y: 126, w: 22, h: 26, label: 'Right Forearm (Back)' },
  { id: 'b-wr-l', area: 'Wrist', view: 'back', sideHint: 'Left', x: 28, y: 152, w: 22, h: 14, label: 'Left Wrist (Back)' },
  { id: 'b-wr-r', area: 'Wrist', view: 'back', sideHint: 'Right', x: 150, y: 152, w: 22, h: 14, label: 'Right Wrist (Back)' },
  { id: 'b-ha-l', area: 'Hand', view: 'back', sideHint: 'Left', x: 26, y: 166, w: 24, h: 24, label: 'Left Hand (Back)' },
  { id: 'b-ha-r', area: 'Hand', view: 'back', sideHint: 'Right', x: 150, y: 166, w: 24, h: 24, label: 'Right Hand (Back)' },
  { id: 'b-th-l', area: 'Thigh', view: 'back', sideHint: 'Left', x: 64, y: 168, w: 34, h: 54, label: 'Left Posterior Thigh' },
  { id: 'b-th-r', area: 'Thigh', view: 'back', sideHint: 'Right', x: 102, y: 168, w: 34, h: 54, label: 'Right Posterior Thigh' },
  { id: 'b-kn-l', area: 'Knee', view: 'back', sideHint: 'Left', x: 66, y: 224, w: 32, h: 26, label: 'Left Posterior Knee' },
  { id: 'b-kn-r', area: 'Knee', view: 'back', sideHint: 'Right', x: 102, y: 224, w: 32, h: 26, label: 'Right Posterior Knee' },
  { id: 'b-ll-l', area: 'Lower leg', view: 'back', sideHint: 'Left', x: 66, y: 252, w: 32, h: 48, label: 'Left Calf / Lower leg' },
  { id: 'b-ll-r', area: 'Lower leg', view: 'back', sideHint: 'Right', x: 102, y: 252, w: 32, h: 48, label: 'Right Calf / Lower leg' },
  { id: 'b-an-l', area: 'Ankle', view: 'back', sideHint: 'Left', x: 66, y: 300, w: 32, h: 18, label: 'Left Ankle (Back)' },
  { id: 'b-an-r', area: 'Ankle', view: 'back', sideHint: 'Right', x: 102, y: 300, w: 32, h: 18, label: 'Right Ankle (Back)' },
  { id: 'b-ft-l', area: 'Foot', view: 'back', sideHint: 'Left', x: 62, y: 318, w: 36, h: 22, label: 'Left Foot (Back)' },
  { id: 'b-ft-r', area: 'Foot', view: 'back', sideHint: 'Right', x: 102, y: 318, w: 36, h: 22, label: 'Right Foot (Back)' },
];

function getDefaultMarkerCoords(
  area: BodyAreaFine,
  side: BodySide
): { view: 'front' | 'back'; x: number; y: number } {
  if (area === 'Unspecified') return { view: 'front', x: 50, y: 50 };
  const preferredView: 'front' | 'back' =
    area === 'Upper back' || area === 'Lower back or pelvis' ? 'back' : 'front';
  const match =
    SVG_REGIONS.find(
      (r) => r.area === area && r.view === preferredView && (!r.sideHint || r.sideHint === side)
    ) ??
    SVG_REGIONS.find((r) => r.area === area && r.view === preferredView) ??
    SVG_REGIONS.find((r) => r.area === area);
  if (!match) return { view: preferredView, x: 50, y: 50 };
  return {
    view: match.view,
    x: ((match.x + match.w / 2) / 200) * 100,
    y: ((match.y + match.h / 2) / 350) * 100,
  };
}

export interface ClinicalBodyMapProps {
  selectedArea: BodyAreaFine;
  selectedSide: BodySide;
  pin?: BodyMapPin;
  exactLocationNote?: string;
  onChangeArea: (area: BodyAreaFine, suggestedSide?: BodySide) => void;
  onChangeSide: (side: BodySide) => void;
  onChangePin?: (pin: BodyMapPin | undefined) => void;
  onChangeLocationNote?: (note: string) => void;
  injuries?: CaseInjuryItem[];
  activeInjuryId?: string;
  onSelectInjury?: (injuryId: string) => void;
  onSetPrimaryInjury?: (injuryId: string) => void;
  onRemoveInjury?: (injuryId: string) => void;
  readOnly?: boolean;
}

export function ClinicalBodyMap({
  selectedArea,
  selectedSide,
  pin,
  exactLocationNote,
  onChangeArea,
  onChangeSide,
  onChangePin,
  onChangeLocationNote,
  injuries = [],
  activeInjuryId,
  onSelectInjury,
  onSetPrimaryInjury,
  onRemoveInjury,
  readOnly = false,
}: ClinicalBodyMapProps) {
  const [search, setSearch] = useState('');
  const [pinMode, setPinMode] = useState(false);

  const activeInjuries = useMemo(
    () => injuries.filter((i) => !i.removed).sort((a, b) => a.number - b.number),
    [injuries]
  );

  const filteredAreas = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [...BODY_AREAS_FINE];
    return BODY_AREAS_FINE.filter((a) => a.toLowerCase().includes(q));
  }, [search]);

  const handleSvgClick = (
    view: 'front' | 'back',
    e: MouseEvent<SVGElement>,
    region?: SvgRegion
  ) => {
    if (readOnly) return;
    const svgEl =
      e.currentTarget instanceof SVGSVGElement
        ? e.currentTarget
        : e.currentTarget.ownerSVGElement ?? e.currentTarget;
    const rect = svgEl.getBoundingClientRect();
    const xPct = Math.max(4, Math.min(96, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.max(3, Math.min(97, Math.round(((e.clientY - rect.top) / rect.height) * 100)));

    if (region) {
      const nextSide: BodySide =
        region.sideHint ?? (isPairedBodyArea(region.area) ? selectedSide : 'Midline');
      onChangeArea(region.area, nextSide);
    }

    if (pinMode && onChangePin) {
      onChangePin({ view, x: xPct, y: yPct });
      setPinMode(false);
    }
  };

  const renderFigure = (view: 'front' | 'back') => {
    const regions = SVG_REGIONS.filter((r) => r.view === view);
    const viewMarkers = activeInjuries
      .map((inj) => {
        const pos = inj.pin ?? getDefaultMarkerCoords(inj.bodyArea, inj.side);
        return { inj, pos };
      })
      .filter(({ pos }) => pos.view === view);

    return (
      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mb-1 flex w-full items-center justify-between px-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          <span>{view === 'front' ? 'R' : 'L'}</span>
          <span className="uppercase tracking-wider">{view === 'front' ? 'Front' : 'Back'}</span>
          <span>{view === 'front' ? 'L' : 'R'}</span>
        </div>
        <svg
          viewBox="0 0 200 350"
          onClick={(e) => {
            if (pinMode) handleSvgClick(view, e);
          }}
          className={cn(
            'h-60 w-auto select-none',
            pinMode && !readOnly && 'cursor-crosshair'
          )}
          role="img"
          aria-label={`Anatomical body map (${view} view)`}
        >
          {/* Base anatomical silhouette */}
          <circle cx="100" cy="26" r="15" className="fill-slate-200 dark:fill-slate-700" />
          <rect x="90" y="40" width="20" height="16" rx="4" className="fill-slate-200 dark:fill-slate-700" />
          <rect x="64" y="56" width="72" height="104" rx="14" className="fill-slate-200 dark:fill-slate-700" />
          {/* Arms */}
          <rect x="33" y="58" width="21" height="108" rx="9" className="fill-slate-200 dark:fill-slate-700" />
          <rect x="146" y="58" width="21" height="108" rx="9" className="fill-slate-200 dark:fill-slate-700" />
          <ellipse cx="40" cy="176" rx="10" ry="12" className="fill-slate-200 dark:fill-slate-700" />
          <ellipse cx="160" cy="176" rx="10" ry="12" className="fill-slate-200 dark:fill-slate-700" />
          {/* Legs & feet */}
          <rect x="67" y="160" width="29" height="156" rx="10" className="fill-slate-200 dark:fill-slate-700" />
          <rect x="104" y="160" width="29" height="156" rx="10" className="fill-slate-200 dark:fill-slate-700" />
          <rect x="64" y="318" width="33" height="18" rx="6" className="fill-slate-200 dark:fill-slate-700" />
          <rect x="103" y="318" width="33" height="18" rx="6" className="fill-slate-200 dark:fill-slate-700" />

          {/* Interactive 19-area regions */}
          {regions.map((r) => {
            const areaMatches = selectedArea === r.area;
            const sideMatches =
              !r.sideHint ||
              selectedSide === 'Both' ||
              selectedSide === 'Midline' ||
              r.sideHint === selectedSide;
            const isSelected = areaMatches && sideMatches;
            return (
              <rect
                key={r.id}
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                rx={5}
                onClick={(e) => {
                  if (readOnly) return;
                  e.stopPropagation();
                  handleSvgClick(view, e, r);
                }}
                className={cn(
                  'transition-colors',
                  !readOnly && 'cursor-pointer',
                  isSelected
                    ? 'fill-indigo-600/40 stroke-indigo-600 stroke-2 dark:fill-indigo-500/45 dark:stroke-indigo-400'
                    : 'fill-transparent stroke-transparent hover:fill-indigo-400/20 hover:stroke-indigo-400'
                )}
              >
                <title>{r.label}</title>
              </rect>
            );
          })}

          {/* Numbered markers for case injuries */}
          {viewMarkers.map(({ inj, pos }) => {
            const cx = (pos.x / 100) * 200;
            const cy = (pos.y / 100) * 350;
            const isActive = inj.id === activeInjuryId;
            return (
              <g
                key={inj.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectInjury?.(inj.id);
                }}
                className={onSelectInjury ? 'cursor-pointer' : undefined}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={inj.isPrimary ? 11 : 9.5}
                  className={cn(
                    inj.isPrimary
                      ? 'fill-rose-600 stroke-white stroke-2'
                      : 'fill-indigo-600 stroke-white stroke-2',
                    isActive && 'stroke-amber-300 stroke-[2.5]'
                  )}
                />
                <text
                  x={cx}
                  y={cy + 3.5}
                  textAnchor="middle"
                  className="fill-white text-[10px] font-bold pointer-events-none"
                >
                  {inj.number}
                </text>
                <title>
                  #{inj.number} {inj.isPrimary ? '(Primary) ' : ''}
                  {inj.bodyArea} ({inj.side})
                </title>
              </g>
            );
          })}

          {/* Draft pin preview when not yet attached to numbered markers or editing active */}
          {pin && pin.view === view && (
            <g className="pointer-events-none">
              <circle
                cx={(pin.x / 100) * 200}
                cy={(pin.y / 100) * 350}
                r={5.5}
                className="fill-amber-500 stroke-white stroke-2"
              />
            </g>
          )}
        </svg>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(280px,360px)_1fr] items-start">
        {/* Front & Back Figures */}
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {renderFigure('front')}
            {renderFigure('back')}
          </div>

          {!readOnly && onChangePin && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setPinMode((v) => !v)}
                className={cn(
                  'inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium cursor-pointer',
                  pinMode
                    ? 'border-amber-600 bg-amber-50 text-amber-800 dark:border-amber-500 dark:bg-amber-950/50 dark:text-amber-200'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                )}
              >
                <MapPin className="h-3.5 w-3.5" />
                {pinMode ? 'Tap figure to place pin…' : pin ? 'Move optional pin' : 'Place optional pin'}
              </button>
              {pin && (
                <button
                  type="button"
                  onClick={() => onChangePin(undefined)}
                  className="text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  Clear pin ({pin.view})
                </button>
              )}
            </div>
          )}
        </div>

        {/* Side Confirmation + Searchable Accessible 19-Area List */}
        <div className="space-y-3">
          {/* Side selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Side confirmation *
              </span>
              <span className="font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                {selectedArea} · {selectedSide}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {BODY_SIDES.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={readOnly}
                  onClick={() => onChangeSide(s)}
                  className={cn(
                    'min-h-[44px] rounded-lg border px-2 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60',
                    selectedSide === s
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Searchable accessible list */}
          {!readOnly && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search body area (19 regions)..."
                  aria-label="Search body area"
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div
                className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3"
                role="listbox"
                aria-label="Body areas"
              >
                {filteredAreas.map((area) => {
                  const active = selectedArea === area;
                  const defaultSide: BodySide = isPairedBodyArea(area)
                    ? selectedSide === 'Midline'
                      ? 'Left'
                      : selectedSide
                    : 'Midline';
                  return (
                    <button
                      key={area}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => onChangeArea(area, defaultSide)}
                      className={cn(
                        'min-h-[44px] rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer',
                        active
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                      )}
                    >
                      {area}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional exact location note */}
          {onChangeLocationNote && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Exact location note (optional)
              </label>
              <input
                type="text"
                disabled={readOnly}
                value={exactLocationNote ?? ''}
                onChange={(e) => onChangeLocationNote(e.target.value)}
                placeholder="e.g., Distal lateral border, 3cm above malleolus"
                className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          )}
        </div>
      </div>

      {/* Numbered Injuries List */}
      {activeInjuries.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Injuries on Body Map ({activeInjuries.length})
          </div>
          <div className="space-y-1.5">
            {activeInjuries.map((inj) => {
              const isSelected = inj.id === activeInjuryId;
              return (
                <div
                  key={inj.id}
                  className={cn(
                    'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs',
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/50 dark:border-indigo-500 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-slate-800'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectInjury?.(inj.id)}
                    className="flex flex-wrap items-center gap-2 text-left cursor-pointer"
                  >
                    <span
                      className={cn(
                        'inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white',
                        inj.isPrimary ? 'bg-rose-600' : 'bg-indigo-600'
                      )}
                    >
                      #{inj.number}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {inj.side} {inj.bodyArea}
                    </span>
                    <span className="text-slate-500">· {inj.injuryType}</span>
                    {inj.isPrimary && (
                      <span className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                        <Star className="h-2.5 w-2.5 fill-current" />
                        Primary
                      </span>
                    )}
                    {inj.pin && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500">
                        <MapPin className="h-2.5 w-2.5" />
                        Pinned ({inj.pin.view})
                      </span>
                    )}
                  </button>

                  {!readOnly && (
                    <div className="flex items-center gap-1.5">
                      {!inj.isPrimary && onSetPrimaryInjury && (
                        <button
                          type="button"
                          onClick={() => onSetPrimaryInjury(inj.id)}
                          className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Mark Primary
                        </button>
                      )}
                      {activeInjuries.length > 1 && onRemoveInjury && (
                        <button
                          type="button"
                          onClick={() => onRemoveInjury(inj.id)}
                          className="inline-flex items-center gap-1 rounded border border-rose-200 px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// Backward-compatible named export
export function BodyMap({
  selected,
  onSelect,
}: {
  selected: BodyArea;
  onSelect: (area: BodyArea) => void;
}) {
  return (
    <div className="text-xs text-slate-500">
      Legacy BodyMap ({selected}) —{' '}
      <button type="button" onClick={() => onSelect(selected)}>
        Select
      </button>
    </div>
  );
}
