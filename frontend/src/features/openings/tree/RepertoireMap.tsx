import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useOpeningTable } from '../../../shared/hooks/useOpeningName';
import { figurineLine } from '../domain/notation';
import { isPlayerMove } from '../domain/openingTree';
import type { Side } from '../domain/playedGame';
import { WorkshopBoard } from '../board/WorkshopBoard';
import { COLOURS, REPERTOIRE } from '../workshop/theme';
import { emphasisOf, visibleNodes, type Emphasis, type Folding } from './fold';
import type { Box, Wanted } from './framing';
import { COMPACT_TAB, fitNames, FONT_SIZE, type FittedName, layoutMap, NAME_DROP, NAME_SIZE, PILL_HEIGHT, ROW, TAB, type PlacedNode } from './mapLayout';
import { openingNames } from './openingNames';
import { withPreview, type MapNode } from './repertoireMap';
import { BOTTOM_BAR, useElementSize, usePanZoom } from './usePanZoom';

export const LANDING_DEPTH = 6;
// Sous cette part des parties du camp, une ligne se replie à l'arrivée (comme le Pruned du flame graph).
const LANDING_SHARES = [0.02, 0.03, 0.05, 0.08, 0.12, 0.2];
// L'échelle sous laquelle les coups ne se lisent plus (15 px à 100 %).
const READABLE = 0.9;
// Dans un volet étroit, la carte n'a ni commandes ni légende et ses colonnes se resserrent : on n'y voit que quelques
// coups à la fois, mais ils se lisent (12 px) ; le survol montre la position.
const NARROW = 420;
const READABLE_MINI = 0.8;
const NO_PREVIEW: readonly (readonly string[])[] = [];
const NO_PINS: readonly string[] = [];
// Plus sombre que le terracotta : le chiffre blanc y reste lisible (≥ 4,5:1).
const BADGE = 'oklch(0.5 0.15 35)';

interface RepertoireMapProps {
  root: MapNode;
  side: Side;
  selected: string;
  onSelect: (key: string) => void;
  /** Clé d'un nœud à rendre visible, centré ou non ; change à chaque demande. */
  focus: { key: string; stamp: number; centre: boolean } | null;
  /** La ligne jouée hors du répertoire, dessinée en fantôme. */
  preview?: readonly (readonly string[])[];
  /** Les lignes ajoutées depuis l'ouverture de la page : la preuve du travail fait reste dépliée. */
  pinned?: readonly string[];
  /** Un nœud dont la suite reste repliée : le joueur y cherche son coup. */
  concealed?: string;
}

interface Hover {
  placed: PlacedNode;
  x: number;
  y: number;
}

export function RepertoireMap({ root: drawn, side, selected, onSelect, focus, preview = NO_PREVIEW, pinned = NO_PINS, concealed }: RepertoireMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const size = useElementSize(container);
  // Une carte repliée ne mesure rien : elle garde la taille qu'elle avait.
  const [mini, setMini] = useState(false);
  if (size.width > 0 && mini !== size.width < NARROW) setMini(!mini);
  const readable = mini ? READABLE_MINI : READABLE;
  const bar = mini ? 0 : BOTTOM_BAR;
  const root = useMemo(() => withPreview(drawn, preview), [drawn, preview]);
  const { transform, handlers, dragged, reveal, hold, zoomBy, fit, setTransform } = usePanZoom(container, bar);
  const pan = (dx: number) => setTransform((current) => ({ ...current, x: current.x + dx, animate: true }));
  const [folding, setFolding] = useState<Folding>({ opened: new Set(), closed: new Set(), revealed: new Set() });
  const [hover, setHover] = useState<Hover | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pills = useRef(new Map<string, SVGGElement>());

  // La sélection et la ligne jouée restent dépliées, quoi qu'il arrive à la carte autour.
  const kept = useMemo(
    () => ({
      ...folding,
      closed: concealed ? new Set([...folding.closed, concealed]) : folding.closed,
      revealed: new Set([...folding.revealed, selected, ...pinned, ...preview.map((line) => line.join(' '))]),
    }),
    [folding, selected, preview, pinned, concealed],
  );
  // Plutôt replier que réduire : on monte le seuil de parties jusqu'à ce que la carte tienne en hauteur à taille de
  // lecture. En largeur, les lignes marquées vont aussi loin qu'il faut : le bord signale ce qui dépasse.
  // Le seuil est choisi une fois, à l'arrivée (ou sur « Fit ») : recalculé à chaque dépliage, il replierait
  // d'autres branches dès qu'on en ouvre une, et la carte bougerait sous le joueur.
  const room = Math.max(0, size.height - bar - 24);
  // Un seuil ne vaut que pour le camp et la taille où il a été choisi : de l'un à l'autre, il se recalcule avant tout cadrage.
  const [landing, setLanding] = useState<{ share: number; mini: boolean; side: Side } | null>(null);
  const share = landing?.mini === mini && landing.side === side ? landing.share : null;
  useEffect(() => {
    if (share !== null || !room) return;
    const fits = LANDING_SHARES.find((candidate) => layoutMap(root, visibleNodes(root, LANDING_DEPTH, candidate * root.games, kept), mini).bounds.height * readable <= room);
    setLanding({ share: fits ?? LANDING_SHARES[LANDING_SHARES.length - 1], mini, side });
  }, [share, room, root, kept, readable, mini, side]);
  const layout = useMemo(
    () => layoutMap(root, visibleNodes(root, LANDING_DEPTH, (share ?? LANDING_SHARES[0]) * root.games, kept), mini),
    [root, kept, share, mini],
  );
  const table = useOpeningTable();
  const names = useMemo(() => (table ? openingNames(root, table) : null), [root, table]);
  // Volet étroit : les noms de la ligne ouverte et de ses coups suivants seulement, le reste n'a pas la place.
  const written = useMemo(() => {
    const labels = new Map<string, string>();
    for (const { node } of layout.nodes) {
      const label = names?.get(node.key)?.label;
      const near = selected === '' ? node.ply === 1 : emphasisOf(node.key, selected) !== 'faded';
      if (label && (!mini || near)) labels.set(node.key, label);
    }
    return fitNames(layout.nodes, labels, mini ? COMPACT_TAB : TAB);
  }, [layout, names, mini, selected]);
  const maxGames = root.games || 1;
  // Un autre camp, une autre carte : le repli repart de zéro. Un nouveau jour ou un ajout ne touchent pas au repli
  // du joueur. Déclaré avant le dévoilement, qui doit lui survivre.
  useEffect(() => {
    setFolding({ opened: new Set(), closed: new Set(), revealed: new Set() });
    setLanding(null);
  }, [side]);
  // Ce qui se voyait reste visible quand la carte change sous le joueur (un jour de plus, une décision) :
  // sans ça, une branche réglée se replie et le joueur perd ses repères.
  const shown = useRef<{ side: Side; keys: string[] }>({ side, keys: [] });
  const lastRoot = useRef(drawn);
  useEffect(() => {
    if (lastRoot.current === drawn) return;
    lastRoot.current = drawn;
    if (shown.current.side !== side) return;
    const keep = shown.current.keys;
    setFolding((current) => ({ ...current, revealed: new Set([...current.revealed, ...keep]) }));
  }, [drawn, side]);

  // Après l'effet du dessus, qui lit ce qui se voyait avant. Tant que le seuil n'est pas choisi, rien n'a encore été montré.
  useEffect(() => {
    if (share === null) return;
    shown.current = { side, keys: layout.nodes.filter((node) => node.node.children.length === 0 || node.hidden > 0).map((node) => node.node.key) };
  }, [layout, side, share]);

  useEffect(() => {
    if (!focus) return;
    setFolding((current) => ({ ...current, revealed: new Set([focus.key]), closed: new Set() }));
  }, [focus]);

  // Déplier une branche ou recevoir des parties redessine la carte : le coup déplié, sinon la position ouverte, ne bouge
  // pas à l'écran. Avant tout cadrage, et avant que le navigateur ne peigne le saut.
  const unfolded = useRef<string | null>(null);
  const held = useRef({ layout, selected });
  useLayoutEffect(() => {
    const before = held.current;
    held.current = { layout, selected };
    if (before.layout === layout) return;
    const key = unfolded.current ?? before.selected;
    const from = before.layout.nodes.find((placed) => placed.node.key === key);
    const to = layout.nodes.find((placed) => placed.node.key === key);
    if (from && to && (from.x !== to.x || from.y !== to.y)) hold(to.x - from.x, to.y - from.y);
  }, [layout, selected, hold]);

  // Sans cette lecture, le navigateur ferait partir le glissement suivant d'avant le décalage : la carte sauterait.
  const canvas = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    if (!transform.animate) canvas.current?.getBoundingClientRect();
  }, [transform]);

  // Un arbre plus haut que le cadre, centré en entier, peut laisser « Start » dehors ; sinon la vue d'ensemble suffit.
  const tall = layout.bounds.height * readable > size.height - bar;
  // Le cadrage attend la taille du conteneur ; il ne touche pas au repli, sinon il effacerait le dévoilement.
  const fitted = useRef<Side | null>(null);
  useEffect(() => {
    if (fitted.current === side || !size.width || share === null) return;
    fitted.current = side;
    fit(layout.bounds, size, readable);
    // La position demandée par l'adresse passe avant la vue d'ensemble : sans ça, elle sortait du cadre.
    if (selected || mini || tall) reveal(frameOf(layout.nodes, selected, mini), size, readable);
  }, [side, size, layout, fit, reveal, selected, share, readable, mini, tall]);

  // « Fit » replie d'abord comme à l'arrivée, puis cadre la carte ainsi repliée.
  const refit = useRef<'whole' | 'selected' | false>(false);
  // D'une taille à l'autre, la carte se recadre à sa nouvelle échelle ; les branches ouvertes le restent.
  const lastMini = useRef(mini);
  useEffect(() => {
    if (lastMini.current === mini) return;
    lastMini.current = mini;
    refit.current = 'selected';
  }, [mini]);
  useEffect(() => {
    if (!refit.current || share === null || !size.width) return;
    const toSelected = refit.current === 'selected';
    refit.current = false;
    fit(layout.bounds, size, readable);
    if (toSelected || tall) reveal(frameOf(layout.nodes, toSelected ? selected : '', mini), size, readable);
  }, [layout, fit, reveal, selected, size, share, readable, mini, tall]);
  const anchor = () => {
    const placed = layout.nodes.find((node) => node.node.key === selected);
    return placed ? { x: placed.x * transform.k + transform.x, y: placed.y * transform.k + transform.y } : undefined;
  };
  // Ce qui dépasse du cadre se signale sur son bord, avec de quoi y aller.
  const overflow = {
    left: layout.bounds.x * transform.k + transform.x < -4,
    right: (layout.bounds.x + layout.bounds.width) * transform.k + transform.x > size.width + 4,
  };

  // Une demande de cadrage n'est servie qu'une fois, dès que son nœud est dessiné : déplier ailleurs ne doit pas ramener la carte.
  const served = useRef<number | null>(null);
  useEffect(() => {
    if (!focus || served.current === focus.stamp || !size.width) return;
    const placed = layout.nodes.find((node) => node.node.key === focus.key);
    if (!placed) return;
    served.current = focus.stamp;
    // Le chemin depuis le départ et les enfants du nœud : la carte bouge le moins possible, et ne dézoome
    // qu'un peu, jusqu'à l'échelle de lecture, pour garder le départ en vue ; au-delà, le nœud et sa suite passent d'abord.
    reveal(frameOf(layout.nodes, focus.key, mini), size, Math.min(transform.k, readable));
    // `transform.k` n'est lu qu'au moment de servir la demande.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, layout.nodes, reveal, size]);

  // La carte rétrécit quand le volet s'élargit : le nœud choisi doit rester dans le cadre.
  useEffect(() => {
    const placed = layout.nodes.find((node) => node.node.key === selected);
    if (!placed || !size.width) return;
    reveal(frameOf(layout.nodes, selected, mini), size, transform.k);
    // Seul un changement de taille relance ce cadrage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.width, size.height]);

  // Le focus clavier suit la sélection quand il est déjà dans la carte.
  useEffect(() => {
    if (!container.current?.contains(document.activeElement)) return;
    pills.current.get(selected)?.focus({ preventScroll: true });
  }, [selected]);

  useEffect(() => () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
  }, []);
  // Au clavier, l'aperçu du survol resterait figé sur un nœud qu'on a quitté.
  useEffect(() => {
    const hide = () => {
      if (hoverTimer.current) clearTimeout(hoverTimer.current);
      setHover(null);
    };
    window.addEventListener('keydown', hide);
    return () => window.removeEventListener('keydown', hide);
  }, []);
  const pointAt = (placed: PlacedNode, x: number, y: number) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    if (hover?.placed.node.key === placed.node.key) {
      setHover({ placed, x, y });
      return;
    }
    setHover(null);
    hoverTimer.current = setTimeout(() => setHover({ placed, x, y }), 350);
  };
  const leave = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    setHover(null);
  };

  // Ce qu'on vient de déplier est amené dans le cadre : sinon les enfants s'ouvrent hors de la vue.
  useEffect(() => {
    const key = unfolded.current;
    if (key === null) return;
    unfolded.current = null;
    const shownBelow = layout.nodes.filter((node) => node.node.key === key || (node.node.key.startsWith(`${key} `) && node.node.path.length === key.split(' ').length + 1));
    if (shownBelow.length) reveal([boxOf(shownBelow), pillBox(shownBelow, key)], size, transform.k);
    // Servi une fois, au rendu qui suit le dépliage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);
  const open = (key: string) => {
    unfolded.current = key;
    setFolding((current) => ({ ...current, opened: new Set([...current.opened, key]), closed: new Set([...current.closed].filter((k) => k !== key)) }));
  };
  const close = (key: string) =>
    setFolding((current) => ({ ...current, opened: new Set([...current.opened].filter((k) => k !== key)), closed: new Set([...current.closed, key]) }));

  const select = (placed: PlacedNode) => {
    leave();
    if (dragged.current) return;
    onSelect(placed.node.owner ?? placed.node.key);
  };

  return (
    <div className="flex h-full flex-col gap-2">
    <div
      ref={container}
      className="relative min-h-0 w-full flex-1 touch-none overflow-hidden rounded-3xl"
      style={{ background: COLOURS.paper, cursor: 'grab' }}
    >
      <svg
        role="tree"
        aria-label="Repertoire"
        className="h-full w-full select-none"
        {...handlers}
        onPointerLeave={leave}
      >
        <style>{FOCUS_STYLE}</style>
        <g
          ref={canvas}
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.k})`,
            transformOrigin: '0 0',
            transition: transform.animate ? 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
          }}
        >
          {layout.edges.map(({ from, to }) => {
            const emphasis = to.node.ghost ? 'plain' : emphasisOf(to.node.key, selected);
            const width = 1 + 9 * Math.sqrt(to.node.games / maxGames);
            return (
              <path
                key={to.node.key}
                d={edgePath(from, to)}
                fill="none"
                stroke={to.node.ghost ? COLOURS.kumquatDeep : emphasis === 'trail' ? COLOURS.leaf : to.node.stub ? COLOURS.sand : COLOURS.leafSoft}
                strokeOpacity={emphasis === 'faded' ? 0.3 : emphasis === 'trail' || to.node.stub || to.node.ghost ? 1 : 0.55}
                strokeWidth={to.node.ghost ? 1.8 : emphasis === 'trail' ? Math.max(4, width) : width}
                strokeDasharray={to.node.stub ? '3 4' : to.node.ghost ? '5 4' : undefined}
                strokeLinecap="round"
              />
            );
          })}
          {layout.nodes.map((placed) => (
            <Pill
              key={placed.node.key}
              placed={placed}
              side={side}
              compact={mini}
              name={names?.get(placed.node.key)?.full}
              written={written.get(placed.node.key)}
              selected={placed.node.key === selected}
              emphasis={placed.node.ghost ? 'plain' : emphasisOf(placed.node.key, selected)}
              onClick={() => select(placed)}
              onDoubleClick={() => placed.node.children.length && !placed.hidden && close(placed.node.key)}
              onOpen={() => open(placed.node.key)}
              onHover={(x, y) => pointAt(placed, x, y)}
              onLeave={leave}
              register={(element) => {
                if (element) pills.current.set(placed.node.key, element);
                else pills.current.delete(placed.node.key);
              }}
            />
          ))}
        </g>
      </svg>
      {!mini && (
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-end gap-3 p-3">
        <div className="pointer-events-auto flex items-center gap-1 rounded-full p-1 text-[13px] font-semibold" style={{ background: COLOURS.cream, color: COLOURS.leaf }}>
          {/* Les flèches de défilement dans la barre, pas sur la carte : sur la carte, elles cachaient des nœuds. */}
          {overflow.left && (
            <MapButton label="Show more on the left" onClick={() => pan(size.width * 0.4)}>
              ←
            </MapButton>
          )}
          {overflow.right && (
            <MapButton label="Show more on the right" onClick={() => pan(-size.width * 0.4)}>
              →
            </MapButton>
          )}
          <MapButton label="Zoom out" onClick={() => zoomBy(1 / 1.25, size, anchor())}>
            −
          </MapButton>
          <span className="w-11 text-center tabular-nums" style={{ color: COLOURS.leafSoft }} aria-label="Zoom level">
            {Math.round(transform.k * 100)}%
          </span>
          <MapButton label="Zoom in" onClick={() => zoomBy(1.25, size, anchor())}>
            +
          </MapButton>
          <MapButton
            label="Reset the view"
            onClick={() => {
              setFolding({ opened: new Set(), closed: new Set(), revealed: new Set() });
              setLanding(null);
              refit.current = 'whole';
            }}
          >
            Reset view
          </MapButton>
        </div>
      </div>
      )}
      {hover && !dragged.current && <HoverBoard hover={hover} name={names?.get(hover.placed.node.key)?.full} side={side} frame={container.current?.getBoundingClientRect()} />}
    </div>
      {!mini && <Legend />}
    </div>
  );
}

const FOCUS_STYLE = `
  [data-faded] { opacity: 0.6; transition: opacity 150ms; }
  [data-faded]:hover { opacity: 1; }
  [role='treeitem']:focus { outline: none; }
  [role='treeitem']:focus-visible > rect.pill, [data-unfold]:focus-visible > rect { stroke: ${COLOURS.kumquatDeep}; stroke-width: 3.5px; stroke-dasharray: none; }
`;

/** Le chemin depuis le départ jusqu'à un nœud, et ses coups suivants. */
const around = (nodes: readonly PlacedNode[], key: string) =>
  nodes.filter(({ node }) => node.san === null || node.key === key || key.startsWith(`${node.key} `) || emphasisOf(node.key, key) === 'next');

function boxOf(nodes: readonly PlacedNode[]): Box {
  const left = Math.min(...nodes.map((node) => node.x - node.width / 2)) - 16;
  const right = Math.max(...nodes.map((node) => node.x + node.width / 2 + 40));
  const top = Math.min(...nodes.map((node) => node.y)) - ROW;
  const bottom = Math.max(...nodes.map((node) => node.y)) + ROW;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Un nœud seul, ou le départ s'il n'est pas dessiné. */
const pillBox = (nodes: readonly PlacedNode[], key: string) => boxOf([nodes.find(({ node }) => node.key === key) ?? nodes[0]]);

/**
 * Ce que la carte garde en vue autour d'un nœud. Au départ d'un volet étroit, les deux premiers coups passent avant
 * « Start » : cadrée sur lui, la carte coupait les réponses en deux au bord droit.
 */
function frameOf(nodes: readonly PlacedNode[], key: string, narrow: boolean): Wanted {
  const path = around(nodes, key);
  const box = boxOf(path);
  if (!narrow || key !== '') return [box, boxOf(path.filter(({ node }) => node.key === key || emphasisOf(node.key, key) === 'next')), pillBox(nodes, key)];
  // En largeur seulement : un arbre plus haut que le volet serait tiré vers son bas, loin de la ligne principale.
  const { x, width } = boxOf(nodes.filter(({ node }) => node.ply <= 2));
  // Au ras des coups, sans la place de leur onglet « + » : chaque pixel de plus cacherait « Start » davantage.
  const start = pillBox(nodes, key);
  // « Start » compte en hauteur seulement : en largeur, c'est lui qui cède.
  return [{ ...box, x, width: width - 52 }, { ...start, x, width: width - 52 }];
}

function MapButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="min-w-8 rounded-full px-2.5 py-1.5 font-bold focus-visible:outline-2"
      style={{ background: COLOURS.sand, color: COLOURS.leaf }}
    >
      {children}
    </button>
  );
}

/** Seuls les codes qui ne se devinent pas : l'épaisseur, le chemin et la ligne jouée se lisent sans légende. */
function Legend() {
  return (
    <ul aria-label="Legend" className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2 text-[12px] font-semibold" style={{ color: COLOURS.leafSoft }}>
      <li className="flex items-center gap-1.5">
        <span className="h-[14px] w-6 rounded-full" style={{ background: COLOURS.cream, boxShadow: `inset 0 0 0 1.5px ${REPERTOIRE}` }} />
        your move
      </li>
      <li className="flex items-center gap-1.5">
        <span className="grid h-[18px] min-w-[22px] place-items-center rounded-full px-1 text-[11px] font-extrabold text-white" style={{ background: BADGE }}>
          n
        </span>
        moves to settle
      </li>
      <li className="flex items-center gap-1.5">
        <span className="rounded-full px-1.5 text-[11px] font-bold" style={{ background: COLOURS.sand, color: COLOURS.leaf }}>
          +3
        </span>
        folded, click to open
      </li>
    </ul>
  );
}

function edgePath(from: PlacedNode, to: PlacedNode): string {
  const x1 = from.x + from.width / 2;
  const x2 = to.x - to.width / 2;
  const mid = (x1 + x2) / 2;
  return `M ${x1} ${from.y} C ${mid} ${from.y}, ${mid} ${to.y}, ${x2} ${to.y}`;
}

interface PillProps {
  placed: PlacedNode;
  side: Side;
  /** Volet étroit : l'onglet des coups repliés dit « + », son nombre reste dans l'étiquette. */
  compact: boolean;
  /** Le nom de l'ouverture, entier pour l'étiquette, et ce qui s'en écrit sous le coup. */
  name?: string;
  written?: FittedName;
  selected: boolean;
  emphasis: Emphasis;
  onClick: () => void;
  onDoubleClick: () => void;
  onOpen: () => void;
  onHover: (x: number, y: number) => void;
  onLeave: () => void;
  register: (element: SVGGElement | null) => void;
}

function Pill({ placed, side, compact, name, written, selected, emphasis, onClick, onDoubleClick, onOpen, onHover, onLeave, register }: PillProps) {
  const { node, x, y, width, label, hidden } = placed;
  const mine = node.san !== null && isPlayerMove(side, node.ply);
  const ghost = node.ghost === true;
  const fill = selected ? COLOURS.leaf : node.stub || ghost ? 'transparent' : mine ? COLOURS.cream : COLOURS.paper;
  const ink = selected ? COLOURS.cream : node.stub ? COLOURS.leafSoft : mine ? COLOURS.leaf : COLOURS.leafSoft;
  const stroke = ghost ? COLOURS.kumquatDeep : node.stub ? COLOURS.sand : mine ? REPERTOIRE : COLOURS.sand;
  const h = PILL_HEIGHT;
  const tab = compact ? COMPACT_TAB : TAB;
  const title = [
    node.san === null ? 'Starting position' : figurineLine(node.path),
    name ?? '',
    node.games ? `${node.games} ${node.games === 1 ? 'game' : 'games'}` : '',
    node.priority !== undefined ? `weak opening ${node.priority}` : '',
    node.toSettle ? `${node.toSettle} ${node.toSettle === 1 ? 'move' : 'moves'} to settle` : '',
    hidden ? `${hidden} folded, press + to unfold` : '',
    ghost ? 'being added' : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <g
      transform={`translate(${x} ${y})`}
      ref={register}
      role="treeitem"
      data-faded={emphasis === 'faded' ? '' : undefined}
      aria-label={title}
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      style={{ cursor: 'pointer' }}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick();
        } else if ((event.key === '+' || event.key === '=') && hidden > 0) {
          event.preventDefault();
          onOpen();
        } else if (event.key === '-' && node.children.length) {
          event.preventDefault();
          onDoubleClick();
        }
      }}
      onDoubleClick={onDoubleClick}
      onPointerEnter={(event) => onHover(event.clientX, event.clientY)}
      onPointerMove={(event) => onHover(event.clientX, event.clientY)}
      onPointerLeave={onLeave}
    >
      <rect x={-width / 2 - 4} y={-ROW / 2 + 1} width={width + 8} height={ROW - 2} fill="transparent" />
      {/* Le vert foncé seul ne suffit pas : au bout d'un chemin du même vert, la pastille s'y fondait. */}
      {selected && <rect x={-width / 2 - 4.5} y={-h / 2 - 4.5} width={width + 9} height={h + 9} rx={h / 2 + 4.5} fill="none" stroke={COLOURS.leaf} strokeWidth={2} />}
      <rect
        className="pill"
        x={-width / 2}
        y={-h / 2}
        width={width}
        height={h}
        rx={h / 2}
        fill={fill}
        stroke={selected ? COLOURS.leaf : stroke}
        strokeWidth={ghost ? 1.8 : mine && !node.stub ? 1.6 : 1}
        strokeDasharray={node.stub ? '2 3' : ghost ? '4 3' : undefined}
      />
      <text
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={FONT_SIZE}
        fontWeight={mine ? 700 : 500}
        fontStyle={node.stub ? 'italic' : undefined}
        fill={ink}
      >
        {label}
      </text>
      {written && (
        <text
          x={written.shift}
          y={NAME_DROP}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={NAME_SIZE}
          fontWeight={500}
          fill={COLOURS.leafSoft}
          // Un liseré de la couleur du fond : une branche qui passe derrière ne barre pas le nom.
          stroke={COLOURS.paper}
          strokeWidth={4}
          strokeLinejoin="round"
          paintOrder="stroke"
          aria-hidden="true"
        >
          {written.text}
        </text>
      )}
      {node.toSettle > 0 && !node.stub && (
        <g transform={`translate(${width / 2 - 2} ${-h / 2 - 3})`} aria-hidden="true">
          <rect x={-11} y={-9} width={node.toSettle > 9 ? 28 : 22} height={18} rx={9} fill={BADGE} stroke={COLOURS.paper} strokeWidth={2} />
          <text x={node.toSettle > 9 ? 3 : 0} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={800} fill="white">
            {node.toSettle}
          </text>
        </g>
      )}
      {hidden > 0 && (
        <g
          transform={`translate(${width / 2 + (compact ? 2 : 6)} 0)`}
          role="button"
          data-unfold=""
          tabIndex={-1}
          aria-label={`Unfold ${hidden} more after ${title}`}
          onClick={(event) => {
            event.stopPropagation();
            onOpen();
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            event.stopPropagation();
            onOpen();
          }}
        >
          <rect x={-2} y={-14} width={tab + 4} height={28} fill="transparent" />
          <rect x={0} y={-10} width={tab} height={20} rx={10} fill={COLOURS.sand} />
          <text x={tab / 2} textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={700} fill={COLOURS.leaf}>
            {compact ? '+' : `+${hidden}`}
          </text>
        </g>
      )}
    </g>
  );
}

function HoverBoard({ hover, name, side, frame }: { hover: Hover; name?: string; side: Side; frame: DOMRect | undefined }) {
  // Toujours au même coin de la carte, loin du pointeur : il ne cache pas la branche qu'on manipule.
  const width = 188;
  // Le nom de l'ouverture peut prendre deux ou trois lignes.
  const height = 300;
  const place = () => {
    if (!frame) return { left: hover.x + 16, top: hover.y + 16 };
    // En miniature, l'aperçu couvrirait la carte : il se pose à côté d'elle, à la hauteur du pointeur.
    if (frame.width < 2 * width + 40) {
      const low = hover.y + height / 2 > window.innerHeight - 12;
      return { left: frame.right + 8, ...(low ? { bottom: 12 } : { top: Math.max(12, hover.y - height / 2) }) };
    }
    // En haut à droite, là où la carte a le moins de nœuds ; à gauche si le pointeur y est déjà.
    const nearRight = hover.x > frame.right - width - 40 && hover.y < frame.top + height;
    return { left: nearRight ? frame.left + 12 : frame.right - width - 12, top: frame.top + 12 };
  };
  return (
    <div role="tooltip" className="pointer-events-none fixed z-40 flex flex-col gap-1.5" style={{ width, ...place() }}>
      <WorkshopBoard path={hover.placed.node.path} flipped={side === 'b'} />
      <span className="rounded-lg px-2 py-1 text-[11px] font-semibold" style={{ background: COLOURS.leaf, color: COLOURS.cream }}>
        {name && <strong className="block text-[12px]">{name}</strong>}
        {hover.placed.node.san === null ? 'Starting position' : figurineLine(hover.placed.node.path)}
        {hover.placed.node.games ? ` · ${hover.placed.node.games} games` : ''}
      </span>
    </div>
  );
}
