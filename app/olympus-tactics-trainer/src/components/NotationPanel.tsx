import React from 'react';
import { Check, CornerDownRight, X } from 'lucide-react';
import { AnalysisNode, AnalysisTree, getMainlineNodes } from '../utils/moveTree';
import { PuzzleMoveNode } from '../types/chess';

interface VariationBlockProps {
  branchNode: AnalysisNode;
  activeNodeId: string | null;
  depth: number;
  onNavigateNode: (nodeId: string) => void;
  onDeleteVariation: (branchNodeId: string) => void;
}

const VariationBlock: React.FC<VariationBlockProps> = ({
  branchNode,
  activeNodeId,
  depth,
  onNavigateNode,
  onDeleteVariation,
}) => {
  // Collect linear continuation along children[0] and track any nested sibling branches
  const nodes: AnalysisNode[] = [];
  const nestedBranches: AnalysisNode[] = [];

  let cursor: AnalysisNode | undefined = branchNode;
  while (cursor) {
    nodes.push(cursor);
    if (cursor.children.length > 1) {
      for (let i = 1; i < cursor.children.length; i++) {
        nestedBranches.push(cursor.children[i]);
      }
    }
    cursor = cursor.children[0];
  }

  return (
    <div
      data-variation-branch={branchNode.id}
      className={`border-l-2 border-blue-400/60 dark:border-blue-500/50 bg-slate-50/90 dark:bg-[#0c1424]/90 ${
        depth > 0 ? 'ml-3 mt-1 mb-1 rounded-r' : 'px-2.5 py-1.5 pl-3'
      }`}
    >
      <div className="flex items-start gap-1.5">
        <CornerDownRight className="w-3 h-3 text-slate-400 shrink-0 mt-1" aria-hidden="true" />
        <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-1 gap-y-0.5 leading-snug">
          {nodes.map((node, idx) => {
            const isActive = node.id === activeNodeId;
            const moveNo = Math.ceil(node.ply / 2);
            const showPrefix = idx === 0 || node.color === 'w';
            const prefix = node.color === 'w' ? `${moveNo}.` : `${moveNo}...`;
            return (
              <span key={node.id} className="inline-flex items-center gap-0.5">
                {showPrefix && (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 select-none">
                    {prefix}
                  </span>
                )}
                <button
                  type="button"
                  data-active-ply={isActive ? 'true' : undefined}
                  data-node-id={node.id}
                  onClick={() => onNavigateNode(node.id)}
                  className={`px-1 py-0.5 rounded-[3px] text-[11px] font-mono transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500 ${
                    isActive
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-blue-100 dark:hover:bg-blue-950/60'
                  }`}
                >
                  {node.san}
                </button>
              </span>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => onDeleteVariation(branchNode.id)}
          aria-label="Delete variation"
          title="Delete variation"
          className="p-0.5 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {nestedBranches.length > 0 && (
        <div className="mt-1 space-y-1">
          {nestedBranches.map((nested) => (
            <VariationBlock
              key={nested.id}
              branchNode={nested}
              activeNodeId={activeNodeId}
              depth={depth + 1}
              onNavigateNode={onNavigateNode}
              onDeleteVariation={onDeleteVariation}
            />
          ))}
        </div>
      )}
    </div>
  );
};

interface NotationPanelProps {
  displayedMoves: PuzzleMoveNode[];
  activeMoveIndex: number;
  analysisTree: AnalysisTree | null;
  activeAnalysisNodeId: string | null;
  onNavigateMove: (targetIndex: number) => void;
  onNavigateNode: (nodeId: string) => void;
  onDeleteVariation: (branchNodeId: string) => void;
}

export const NotationPanel: React.FC<NotationPanelProps> = ({
  displayedMoves,
  activeMoveIndex,
  analysisTree,
  activeAnalysisNodeId,
  onNavigateMove,
  onNavigateNode,
  onDeleteVariation,
}) => {
  // Analysis mode: render full move tree (mainline table + indented sublines/variations)
  if (analysisTree) {
    const mainline = getMainlineNodes(analysisTree);
    const pairs: Array<{
      moveNo: number;
      white?: AnalysisNode;
      black?: AnalysisNode;
      whiteAlts: AnalysisNode[];
      blackAlts: AnalysisNode[];
    }> = [];

    let nextMoveNo = 1;
    for (let i = 0; i < mainline.length; i++) {
      const node = mainline[i];
      const prevNode = i === 0 ? analysisTree.root : mainline[i - 1];
      if (node.color === 'w') {
        pairs.push({
          moveNo: nextMoveNo++,
          white: node,
          black: mainline[i + 1]?.color === 'b' ? mainline[i + 1] : undefined,
          whiteAlts: prevNode ? prevNode.children.slice(1) : [],
          blackAlts: node.children.slice(1),
        });
        if (mainline[i + 1]?.color === 'b') i++;
      } else {
        pairs.push({
          moveNo: nextMoveNo++,
          black: node,
          whiteAlts: [],
          blackAlts: prevNode ? prevNode.children.slice(1) : [],
        });
      }
    }

    const rootAlts = pairs.length === 0 ? analysisTree.root.children.slice(1) : [];

    return (
      <div className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono text-xs tabular-nums">
        {rootAlts.map((alt) => (
          <VariationBlock
            key={alt.id}
            branchNode={alt}
            activeNodeId={activeAnalysisNodeId}
            depth={0}
            onNavigateNode={onNavigateNode}
            onDeleteVariation={onDeleteVariation}
          />
        ))}
        {pairs.map((pair) => {
          const allAlts = [...pair.whiteAlts, ...pair.blackAlts];
          return (
            <div key={pair.moveNo}>
              <div className="grid grid-cols-[44px_1fr_1fr] items-stretch">
                <div className="px-2.5 py-1.5 bg-slate-50 dark:bg-[#0d1525] text-slate-400 border-r border-slate-100 dark:border-slate-800/70 select-none">
                  {pair.moveNo}.
                </div>
                {([pair.white, pair.black] as const).map((node, sideIdx) => {
                  if (!node) return <div key={sideIdx} className="px-2.5 py-1.5" />;
                  const isActive = node.id === activeAnalysisNodeId;
                  const isSol = Boolean(node.isPuzzleSolution);
                  const isTrigger = Boolean(node.isTrigger);
                  return (
                    <button
                      key={node.id}
                      type="button"
                      data-active-ply={isActive ? 'true' : undefined}
                      data-node-id={node.id}
                      onClick={() => onNavigateNode(node.id)}
                      className={`px-2.5 py-1.5 text-left flex items-center justify-between gap-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                        isActive
                          ? 'bg-blue-600 text-white font-semibold'
                          : isSol
                            ? 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/35'
                            : isTrigger
                              ? 'text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#17233b]'
                      }`}
                    >
                      <span>{node.san}</span>
                      {isSol && !isActive && (
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {allAlts.length > 0 && (
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 border-t border-slate-100 dark:border-slate-800/60">
                  {allAlts.map((alt) => (
                    <VariationBlock
                      key={alt.id}
                      branchNode={alt}
                      activeNodeId={activeAnalysisNodeId}
                      depth={0}
                      onNavigateNode={onNavigateNode}
                      onDeleteVariation={onDeleteVariation}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // Standard solving mode: linear move table
  const movePairs: Array<{
    moveNo: number;
    white?: { node: PuzzleMoveNode; idx: number };
    black?: { node: PuzzleMoveNode; idx: number };
  }> = [];
  let nextMoveNo = 1;
  displayedMoves.forEach((node, idx) => {
    if (node.color === 'w') {
      movePairs.push({ moveNo: nextMoveNo++, white: { node, idx } });
    } else {
      const last = movePairs[movePairs.length - 1];
      if (last && !last.black) {
        last.black = { node, idx };
      } else {
        movePairs.push({ moveNo: nextMoveNo++, black: { node, idx } });
      }
    }
  });

  return (
    <div className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono text-xs tabular-nums">
      {movePairs.map((pair) => (
        <div key={pair.moveNo} className="grid grid-cols-[44px_1fr_1fr] items-stretch">
          <div className="px-2.5 py-1.5 bg-slate-50 dark:bg-[#0d1525] text-slate-400 border-r border-slate-100 dark:border-slate-800/70 select-none">
            {pair.moveNo}.
          </div>
          {(['white', 'black'] as const).map((side) => {
            const cell = pair[side];
            if (!cell) return <div key={side} className="px-2.5 py-1.5" />;
            const isActive = cell.idx === activeMoveIndex;
            const isSol = Boolean(cell.node.isPuzzleSolution);
            const isTrigger = Boolean(cell.node.isTrigger);
            return (
              <button
                key={side}
                type="button"
                data-active-ply={isActive ? 'true' : undefined}
                onClick={() => onNavigateMove(cell.idx)}
                className={`px-2.5 py-1.5 text-left flex items-center justify-between gap-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                  isActive
                    ? 'bg-blue-600 text-white font-semibold'
                    : isSol
                      ? 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/35'
                      : isTrigger
                        ? 'text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#17233b]'
                }`}
              >
                <span>{cell.node.san}</span>
                {isSol && !isActive && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
};
