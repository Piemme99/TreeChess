import { hierarchy, tree } from 'd3-hierarchy';
import { figurine } from '../domain/notation';
import type { VisibleNode } from './fold';
import type { MapNode } from './repertoireMap';

// De quoi écrire le nom de l'ouverture sous le coup.
export const ROW = 40;
export const COLUMN = 112;
export const PILL_HEIGHT = 24;
export const FONT_SIZE = 15;
const CHAR = 8.6;
const PADDING = 18;
/** L'onglet « +N » des coups repliés ; dans un volet étroit, un simple « + ». */
export const TAB = 34;
export const COMPACT_TAB = 20;
const COMPACT_GAP = 16;

export interface PlacedNode {
  node: MapNode;
  hidden: number;
  x: number;
  y: number;
  width: number;
  label: string;
}

export interface PlacedEdge {
  from: PlacedNode;
  to: PlacedNode;
}

export interface MapLayout {
  nodes: PlacedNode[];
  edges: PlacedEdge[];
  bounds: { x: number; y: number; width: number; height: number };
}

/** Le coup tel qu'il se lit sur la carte : le numéro pour les Blancs, le coup seul pour les Noirs. */
export function labelOf(node: MapNode): string {
  if (node.san === null) return 'Start';
  return figurine(node.ply % 2 === 1 ? `${Math.ceil(node.ply / 2)}.${node.san}` : node.san);
}

/**
 * Les nœuds visibles disposés de gauche à droite, un demi-coup par colonne. `compact` : dans un volet étroit, chaque
 * colonne ne prend que la place de ses coups, pour les garder lisibles plutôt que de réduire la carte.
 */
export function layoutMap(root: MapNode, visible: readonly VisibleNode[], compact = false): MapLayout {
  const shown = new Map(visible.map((entry) => [entry.node.key, entry]));
  const children = (node: MapNode) => node.children.filter((child) => shown.has(child.key));
  const placed = tree<MapNode>().nodeSize([ROW, COLUMN])(hierarchy(root, children));

  const byKey = new Map<string, PlacedNode>();
  placed.each((point) => {
    const label = labelOf(point.data);
    byKey.set(point.data.key, {
      node: point.data,
      hidden: shown.get(point.data.key)!.hidden,
      x: point.depth * COLUMN,
      y: point.x,
      width: label.length * CHAR + PADDING,
      label,
    });
  });
  const nodes = [...byKey.values()];
  if (compact) tighten(nodes);
  const edges = placed.links().map((link) => ({ from: byKey.get(link.source.data.key)!, to: byKey.get(link.target.data.key)! }));

  const minY = Math.min(...nodes.map((node) => node.y)) - ROW;
  const maxY = Math.max(...nodes.map((node) => node.y)) + ROW;
  const maxX = Math.max(...nodes.map((node) => node.x + node.width / 2 + 40));
  return { nodes, edges, bounds: { x: -40, y: minY, width: maxX + 40, height: maxY - minY } };
}

/** Le nom de l'ouverture, sous la pastille du coup. */
export const NAME_SIZE = 13;
export const NAME_DROP = 21;
const NAME_CHAR = 7;
const NAME_MAX = 180;
/** La pastille « à trancher » dessinée par la carte : au-dessus du coup, large de deux chiffres au plus. */
const BADGE_RISE = PILL_HEIGHT / 2 + 3;
const BADGE_HEIGHT = 18;
const BADGE_WIDTH = 28;

export interface FittedName {
  text: string;
  /** Décalage du nom par rapport au centre de son coup, vers le côté libre. */
  shift: number;
}

/**
 * Les noms tels qu'ils tiennent sous leur coup, posés de gauche à droite : décalés vers le côté libre, puis coupés avant
 * de toucher un coup ou un autre nom, tus quand il n'en resterait rien de lisible (le survol les donne en entier).
 */
export function fitNames(nodes: readonly PlacedNode[], labels: ReadonlyMap<string, string>, tab: number): Map<string, FittedName> {
  const fitted = new Map<string, FittedName>();
  const placed: { y: number; right: number }[] = [];
  for (const node of [...nodes].sort((a, b) => a.x - b.x)) {
    const label = labels.get(node.node.key);
    if (!label) continue;
    let left = NAME_MAX / 2;
    let right = NAME_MAX / 2;
    // La place à droite si le nom voisin garde la sienne ; un nom court peut aller jusque sous le coup suivant.
    let shared = right;
    for (const other of nodes) {
      const drop = other.y - node.y;
      const gap = Math.abs(other.x - node.x);
      // La pastille des coups à trancher, posée au coin du coup d'en dessous, se peint par-dessus le nom.
      if (other.node.toSettle > 0 && !other.node.stub && Math.abs(drop - BADGE_RISE - NAME_DROP) < (BADGE_HEIGHT + NAME_SIZE) / 2) {
        const start = other.x - node.x + other.width / 2 - 13;
        if (start + BADGE_WIDTH / 2 > 0) right = Math.min(right, start - 3);
        else left = Math.min(left, -start - BADGE_WIDTH - 3);
      }
      if (!gap) continue;
      if (Math.abs(drop - NAME_DROP) < PILL_HEIGHT / 2 + NAME_SIZE / 2) {
        if (other.x > node.x) right = Math.min(right, gap - other.width / 2 - 4);
        else left = Math.min(left, gap - other.width / 2 - 4 - (other.hidden > 0 ? tab + 6 : 0));
      }
      if (other.x > node.x && labels.has(other.node.key) && Math.abs(drop) < NAME_SIZE) {
        right = Math.min(right, gap - other.width / 2);
        shared = Math.min(shared, gap / 2 - 3);
      }
    }
    for (const name of placed) if (Math.abs(name.y - node.y) < NAME_SIZE) left = Math.min(left, node.x - name.right - 6);
    const room = (side: number) => Math.floor((left + side) / NAME_CHAR);
    const text = label.length <= room(Math.min(shared, right)) ? label : shorten(plain(label), room(right));
    if (!text) continue;
    const half = (text.length * NAME_CHAR) / 2;
    const shift = Math.min(Math.max(0, half - left), right - half);
    fitted.set(node.node.key, { text, shift });
    placed.push({ y: node.y, right: node.x + shift + half });
  }
  return fitted;
}

/** « Sicilian Defense » se comprend sans « Defense » ; mais « King's Indian Attack » n'est pas la « King's Indian ». */
const plain = (label: string) => label.replace(/ (Defense|Variation)$/, '');

/** Coupé entre deux mots si possible ; sous cinq lettres, un bout de nom ne dit plus rien. */
function shorten(label: string, room: number): string | null {
  if (label.length <= room) return label;
  if (room < 6) return null;
  const cut = label.slice(0, room - 1);
  const word = cut.lastIndexOf(' ');
  return `${(word >= 5 ? cut.slice(0, word) : cut).replace(/[\s,'-]+$/, '')}…`;
}

function tighten(nodes: readonly PlacedNode[]) {
  const columns = new Map<number, PlacedNode[]>();
  for (const node of nodes) columns.set(node.x, [...(columns.get(node.x) ?? []), node]);
  let x = 0;
  let before = 0;
  for (const [, column] of [...columns].sort(([a], [b]) => a - b)) {
    const half = Math.max(...column.map((node) => node.width / 2));
    if (before) x += before + COMPACT_GAP + half;
    before = half + (column.some((node) => node.hidden > 0) ? COMPACT_TAB : 0);
    for (const node of column) node.x = x;
  }
}
