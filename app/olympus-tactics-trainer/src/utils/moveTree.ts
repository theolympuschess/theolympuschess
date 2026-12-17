import { Chess } from 'chess.js';
import { PreparedPuzzle, PuzzleMoveNode } from '../types/chess';

export interface AnalysisNode {
  id: string;
  parentId: string | null;
  ply: number; // 0 for root, 1+ for half-moves
  san: string;
  uci: string;
  fen: string;
  from: string;
  to: string;
  color: 'w' | 'b';
  isPuzzleSolution?: boolean;
  isTrigger?: boolean;
  isVariation?: boolean;
  children: AnalysisNode[];
}

export interface AnalysisTree {
  root: AnalysisNode;
  nextId: number;
}

export interface VariationItem {
  firstNode: AnalysisNode;
  nodes: AnalysisNode[]; // linear continuation along children[0]
  nestedVariations: Array<{ afterIndex: number; branchNode: AnalysisNode }>;
}

const DEFAULT_START_FEN = new Chess().fen();

function cloneNode(node: AnalysisNode): AnalysisNode {
  return {
    ...node,
    children: node.children.map(cloneNode),
  };
}

export function createAnalysisTree(moves: PuzzleMoveNode[], startFen = DEFAULT_START_FEN): AnalysisTree {
  const root: AnalysisNode = {
    id: 'root',
    parentId: null,
    ply: 0,
    san: '',
    uci: '',
    fen: startFen,
    from: '',
    to: '',
    color: 'b',
    children: [],
  };

  let cursor = root;
  let nextId = 1;
  for (const mv of moves) {
    const node: AnalysisNode = {
      id: `n${nextId++}`,
      parentId: cursor.id,
      ply: mv.ply,
      san: mv.san,
      uci: mv.uci,
      fen: mv.fen,
      from: mv.from,
      to: mv.to,
      color: mv.color,
      isPuzzleSolution: mv.isPuzzleSolution,
      isTrigger: mv.isTrigger,
      isVariation: false,
      children: [],
    };
    cursor.children = [node];
    cursor = node;
  }

  return { root, nextId };
}

export function findNodeById(root: AnalysisNode, id: string): AnalysisNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findNodeById(child, id);
    if (found) return found;
  }
  return null;
}

export function getMainlineNodes(tree: AnalysisTree): AnalysisNode[] {
  const result: AnalysisNode[] = [];
  let cursor: AnalysisNode | undefined = tree.root.children[0];
  while (cursor) {
    result.push(cursor);
    cursor = cursor.children[0];
  }
  return result;
}

export function getNodeIdAtPly(tree: AnalysisTree, moveIndex: number): string {
  if (moveIndex < 0) return tree.root.id;
  const mainline = getMainlineNodes(tree);
  const clamped = Math.min(moveIndex, mainline.length - 1);
  return mainline[clamped]?.id ?? tree.root.id;
}

export function getLineTipId(tree: AnalysisTree, nodeId: string): string {
  const start = findNodeById(tree.root, nodeId) ?? tree.root;
  let cursor = start;
  while (cursor.children.length > 0) {
    cursor = cursor.children[0];
  }
  return cursor.id;
}

export function getPrevNodeId(tree: AnalysisTree, nodeId: string): string {
  const node = findNodeById(tree.root, nodeId);
  if (!node || !node.parentId) return tree.root.id;
  return node.parentId;
}

export function getNextNodeId(tree: AnalysisTree, nodeId: string): string {
  const node = findNodeById(tree.root, nodeId);
  if (!node || node.children.length === 0) return nodeId;
  return node.children[0].id;
}

export function getMainlineNodeIds(tree: AnalysisTree): Set<string> {
  const set = new Set<string>([tree.root.id]);
  let cursor: AnalysisNode | undefined = tree.root.children[0];
  while (cursor) {
    set.add(cursor.id);
    cursor = cursor.children[0];
  }
  return set;
}

export function getActiveLineLength(tree: AnalysisTree, nodeId: string): number {
  const tipId = getLineTipId(tree, nodeId);
  const tip = findNodeById(tree.root, tipId);
  return tip ? tip.ply : 0;
}

export interface AddMoveResult {
  tree: AnalysisTree;
  nodeId: string;
  move: {
    san: string;
    uci: string;
    fen: string;
    isCheck: boolean;
    isCapture: boolean;
    isCastle: boolean;
  };
  createdVariation: boolean;
  reusedExisting: boolean;
}

/**
 * Adds a legal chess move as a child of `parentId`.
 * - If the same UCI move already exists under `parentId`, navigates to it without duplicating.
 * - If `parentId` has no children, extends the current line (mainline or subline).
 * - If `parentId` already has a continuation, appends a new subline / variation.
 */
export function addMoveToTree(
  tree: AnalysisTree,
  parentId: string,
  from: string,
  to: string,
  promotion?: string
): AddMoveResult | null {
  const currentParent = findNodeById(tree.root, parentId);
  if (!currentParent) return null;

  const chess = new Chess(currentParent.fen);
  let mv = null;
  try {
    mv = chess.move({ from, to, promotion: promotion as 'q' | 'r' | 'b' | 'n' | undefined });
  } catch {
    return null;
  }
  if (!mv) return null;

  const uci = `${mv.from}${mv.to}${mv.promotion || ''}`.toLowerCase();
  const isCheck = chess.inCheck();
  const isCapture = Boolean(mv.captured);
  const isCastle = mv.flags.includes('k') || mv.flags.includes('q');
  const nextFen = chess.fen();

  // Check if this move already exists under parentId (exact Lichess behavior: jump to it)
  const existing = currentParent.children.find((c) => c.uci.toLowerCase() === uci);
  if (existing) {
    return {
      tree,
      nodeId: existing.id,
      move: { san: existing.san, uci: existing.uci, fen: existing.fen, isCheck, isCapture, isCastle },
      createdVariation: false,
      reusedExisting: true,
    };
  }

  const nextRoot = cloneNode(tree.root);
  const targetParent = findNodeById(nextRoot, parentId);
  if (!targetParent) return null;

  const createsNewBranch = targetParent.children.length > 0;
  const newNode: AnalysisNode = {
    id: `n${tree.nextId}`,
    parentId: targetParent.id,
    ply: targetParent.ply + 1,
    san: mv.san,
    uci,
    fen: nextFen,
    from: mv.from,
    to: mv.to,
    color: mv.color,
    isVariation: Boolean(targetParent.isVariation) || createsNewBranch,
    children: [],
  };

  targetParent.children.push(newNode);

  return {
    tree: { root: nextRoot, nextId: tree.nextId + 1 },
    nodeId: newNode.id,
    move: { san: mv.san, uci, fen: nextFen, isCheck, isCapture, isCastle },
    createdVariation: createsNewBranch,
    reusedExisting: false,
  };
}

/**
 * Deletes a subline/variation branch (must be a non-mainline child of its parent).
 * Returns the updated tree and a safe activeNodeId.
 */
export function deleteVariationBranch(
  tree: AnalysisTree,
  branchNodeId: string,
  activeNodeId: string
): { tree: AnalysisTree; activeNodeId: string } {
  const mainlineIds = getMainlineNodeIds(tree);
  if (mainlineIds.has(branchNodeId)) {
    return { tree, activeNodeId };
  }

  const nextRoot = cloneNode(tree.root);
  const target = findNodeById(nextRoot, branchNodeId);
  if (!target || !target.parentId) return { tree, activeNodeId };

  const parent = findNodeById(nextRoot, target.parentId);
  if (!parent) return { tree, activeNodeId };

  const childIdx = parent.children.findIndex((c) => c.id === branchNodeId);
  if (childIdx <= 0) return { tree, activeNodeId }; // Safety: never remove primary continuation

  const wasInsideDeleted = Boolean(findNodeById(target, activeNodeId));
  parent.children.splice(childIdx, 1);

  return {
    tree: { root: nextRoot, nextId: tree.nextId },
    activeNodeId: wasInsideDeleted ? parent.id : activeNodeId,
  };
}

/**
 * Formats the ply number for standard chess move notation.
 * e.g. ply 1 (White) -> "1.", ply 2 (Black) -> "1..."
 */
export function formatMovePrefix(ply: number, color: 'w' | 'b', forceNumber: boolean): string {
  const moveNo = Math.ceil(ply / 2);
  if (color === 'w') return `${moveNo}. `;
  if (forceNumber) return `${moveNo}... `;
  return '';
}

function serializeLinePgn(
  firstNode: AnalysisNode,
  isVariationStart: boolean,
  siblingAlts: AnalysisNode[] = []
): string {
  const parts: string[] = [];
  let cursor: AnalysisNode | undefined = firstNode;
  let forceBlackNum = isVariationStart;
  let currentAlts: AnalysisNode[] = siblingAlts;

  while (cursor) {
    const moveNo = Math.ceil(cursor.ply / 2);
    let token = cursor.san;
    if (cursor.color === 'w') {
      token = `${moveNo}. ${cursor.san}`;
    } else if (forceBlackNum) {
      token = `${moveNo}... ${cursor.san}`;
    }
    parts.push(token);

    forceBlackNum = false;

    // Emit alternative moves for this exact ply right after the played move (standard PGN)
    if (currentAlts.length > 0) {
      for (const alt of currentAlts) {
        parts.push(`(${serializeLinePgn(alt, true)})`);
      }
      // Following Black move needs its move number after a parenthesized variation
      forceBlackNum = true;
    }

    const next: AnalysisNode | undefined = cursor.children[0];
    currentAlts = cursor.children.length > 1 ? cursor.children.slice(1) : [];
    cursor = next;
  }

  return parts.join(' ');
}

/**
 * Builds full PGN including headers and parenthesized variations (sublines).
 */
export function buildTreePgn(puzzle: PreparedPuzzle, tree: AnalysisTree): string {
  const headers: string[] = [
    `[Event "${puzzle.perf ? `Lichess ${puzzle.perf}` : 'Olympus Tactics Trainer'}"]`,
    `[Site "${puzzle.gameId ? `https://lichess.org/${puzzle.gameId}` : 'Olympus Tactics Trainer'}"]`,
    puzzle.white ? `[White "${puzzle.white}"]` : '',
    puzzle.black ? `[Black "${puzzle.black}"]` : '',
    puzzle.whiteRating ? `[WhiteElo "${puzzle.whiteRating}"]` : '',
    puzzle.blackRating ? `[BlackElo "${puzzle.blackRating}"]` : '',
    `[PuzzleId "${puzzle.id}"]`,
  ].filter(Boolean);

  const mainFirst = tree.root.children[0];
  const mainText = mainFirst
    ? serializeLinePgn(mainFirst, false, tree.root.children.slice(1))
    : '';

  return `${headers.join('\n')}\n\n${mainText} *`.trim();
}
