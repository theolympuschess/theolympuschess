import test from 'node:test';
import assert from 'node:assert/strict';
import { OFFLINE_PUZZLES } from '../data/offlineBank';
import { preparePuzzle } from './puzzleEngine';
import {
  addMoveToTree,
  buildTreePgn,
  createAnalysisTree,
  deleteVariationBranch,
  findNodeById,
  getActiveLineLength,
  getLineTipId,
  getMainlineNodes,
  getNextNodeId,
  getPrevNodeId,
} from './moveTree';

function getFirstPrepared() {
  const prep = preparePuzzle(OFFLINE_PUZZLES[0]);
  assert.ok(prep);
  return prep;
}

test('createAnalysisTree preserves gameMoves and solutionMoves as mainline', () => {
  const prep = getFirstPrepared();
  const full = [...prep.gameMoves, ...prep.solutionMoves];
  const tree = createAnalysisTree(full);
  const mainline = getMainlineNodes(tree);

  assert.equal(mainline.length, full.length);
  assert.equal(mainline[0].san, full[0].san);
  assert.equal(mainline[mainline.length - 1].san, full[full.length - 1].san);
  assert.equal(mainline[mainline.length - 1].isPuzzleSolution, true);
});

test('addMoveToTree appends to mainline at tip and creates subline when branching earlier', () => {
  const startTree = createAnalysisTree([]);

  // 1. e4 e5
  const r1 = addMoveToTree(startTree, startTree.root.id, 'e2', 'e4');
  assert.ok(r1);
  assert.equal(r1.createdVariation, false);
  const r2 = addMoveToTree(r1.tree, r1.nodeId, 'e7', 'e5');
  assert.ok(r2);
  assert.equal(r2.createdVariation, false);
  assert.equal(getMainlineNodes(r2.tree).map((n) => n.san).join(' '), 'e4 e5');

  // Step back to after 1. e4 and play 1... c5 -> creates subline
  const r3 = addMoveToTree(r2.tree, r1.nodeId, 'c7', 'c5');
  assert.ok(r3);
  assert.equal(r3.createdVariation, true);
  assert.equal(r3.reusedExisting, false);

  const afterE4 = findNodeById(r3.tree.root, r1.nodeId);
  assert.ok(afterE4);
  assert.equal(afterE4.children.length, 2);
  assert.equal(afterE4.children[0].san, 'e5');
  assert.equal(afterE4.children[1].san, 'c5');
  assert.equal(afterE4.children[1].isVariation, true);

  // Re-playing existing move 1... c5 jumps without duplicating
  const dup = addMoveToTree(r3.tree, r1.nodeId, 'c7', 'c5');
  assert.ok(dup);
  assert.equal(dup.reusedExisting, true);
  assert.equal(dup.nodeId, r3.nodeId);
  assert.equal(findNodeById(dup.tree.root, r1.nodeId)?.children.length, 2);

  // Extending inside subline: 2. Nf3
  const r4 = addMoveToTree(r3.tree, r3.nodeId, 'g1', 'f3');
  assert.ok(r4);
  assert.equal(r4.createdVariation, false);
  assert.equal(findNodeById(r4.tree.root, r4.nodeId)?.isVariation, true);
  assert.equal(getActiveLineLength(r4.tree, r4.nodeId), 3);

  // Mainline stays untouched
  assert.equal(getMainlineNodes(r4.tree).map((n) => n.san).join(' '), 'e4 e5');
});

test('navigation arrows traverse back and forth inside sublines and return cleanly to mainline', () => {
  let tree = createAnalysisTree([]);
  const e4 = addMoveToTree(tree, 'root', 'e2', 'e4')!;
  tree = e4.tree;
  const e5 = addMoveToTree(tree, e4.nodeId, 'e7', 'e5')!;
  tree = e5.tree;
  const c5 = addMoveToTree(tree, e4.nodeId, 'c7', 'c5')!;
  tree = c5.tree;
  const nf3 = addMoveToTree(tree, c5.nodeId, 'g1', 'f3')!;
  tree = nf3.tree;

  assert.equal(getLineTipId(tree, c5.nodeId), nf3.nodeId);
  assert.equal(getPrevNodeId(tree, nf3.nodeId), c5.nodeId);
  assert.equal(getPrevNodeId(tree, c5.nodeId), e4.nodeId);
  assert.equal(getNextNodeId(tree, c5.nodeId), nf3.nodeId);
  assert.equal(getNextNodeId(tree, e4.nodeId), e5.nodeId);
  assert.equal(getPrevNodeId(tree, 'root'), 'root');
});

test('nested sublines and deleteVariationBranch work safely', () => {
  let tree = createAnalysisTree([]);
  const e4 = addMoveToTree(tree, 'root', 'e2', 'e4')!;
  const e5 = addMoveToTree(e4.tree, e4.nodeId, 'e7', 'e5')!;
  const c5 = addMoveToTree(e5.tree, e4.nodeId, 'c7', 'c5')!;
  const nf3 = addMoveToTree(c5.tree, c5.nodeId, 'g1', 'f3')!;
  const nc3 = addMoveToTree(nf3.tree, c5.nodeId, 'b1', 'c3')!; // nested inside c5 variation
  tree = nc3.tree;

  // Deleting nested branch while standing inside it moves pointer to c5
  const delNested = deleteVariationBranch(tree, nc3.nodeId, nc3.nodeId);
  assert.equal(delNested.activeNodeId, c5.nodeId);
  assert.equal(findNodeById(delNested.tree.root, c5.nodeId)?.children.length, 1);

  // Attempting to delete mainline node is a no-op
  const delMain = deleteVariationBranch(delNested.tree, e5.nodeId, e5.nodeId);
  assert.equal(getMainlineNodes(delMain.tree).length, 2);

  // Deleting top-level variation c5 removes it and moves active pointer to e4
  const delVar = deleteVariationBranch(delMain.tree, c5.nodeId, nf3.nodeId);
  assert.equal(delVar.activeNodeId, e4.nodeId);
  assert.equal(findNodeById(delVar.tree.root, e4.nodeId)?.children.length, 1);
});

test('buildTreePgn exports mainline and parenthesized variations', () => {
  const prep = getFirstPrepared();
  let tree = createAnalysisTree([]);
  const e4 = addMoveToTree(tree, 'root', 'e2', 'e4')!;
  const e5 = addMoveToTree(e4.tree, e4.nodeId, 'e7', 'e5')!;
  const c5 = addMoveToTree(e5.tree, e4.nodeId, 'c7', 'c5')!;
  const nf3 = addMoveToTree(c5.tree, c5.nodeId, 'g1', 'f3')!;
  const nf3Main = addMoveToTree(nf3.tree, e5.nodeId, 'g1', 'f3')!;
  const pgn = buildTreePgn(prep, nf3Main.tree);

  assert.ok(pgn.includes(`[PuzzleId "${prep.id}"]`));
  assert.ok(pgn.includes('1. e4 e5 (1... c5 2. Nf3) 2. Nf3'));
});
