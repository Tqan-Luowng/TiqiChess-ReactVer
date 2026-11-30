import { useCallback, useRef, useState } from 'react';
import {
  SandboxExplorer,
  type SandboxAnalysisDto,
  type SandboxStep,
} from '../shared/analysis/index.ts';
import type { Move, Position } from '../shared/chess/index.ts';
import { useSandboxAnalysisMutation } from './useEngineQueries.ts';
import type { SoundClipId } from './useSoundEffects.ts';

export interface SandboxSnapshot {
  anchorLabel: string;
  branchNotation: string;
  currentFen: string;
  currentPosition: Position;
  lastStep: SandboxStep | null;
  canStepBack: boolean;
  canStepForward: boolean;
}

function buildSnapshot(explorer: SandboxExplorer): SandboxSnapshot {
  return {
    anchorLabel: explorer.getAnchorLabel(),
    branchNotation: explorer.formatBranchNotation(),
    currentFen: explorer.getCurrentFen(),
    currentPosition: explorer.getCurrentPosition(),
    lastStep: explorer.getLastPlayedStep(),
    canStepBack: explorer.canStepBack(),
    canStepForward: explorer.canStepForward(),
  };
}

export function useSandboxSession(playSound: (id: SoundClipId) => void) {
  const explorerRef = useRef<SandboxExplorer | null>(null);
  const reqSeqRef = useRef(0);

  const [active, setActive] = useState(false);
  const [anchoredBeforeOpp, setAnchoredBeforeOpp] = useState(false);
  const [snapshot, setSnapshot] = useState<SandboxSnapshot | null>(null);
  const [analysis, setAnalysis] = useState<SandboxAnalysisDto | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const sandboxMutation = useSandboxAnalysisMutation();

  const requestAnalysis = useCallback(
    (targetFen: string, lastStep: SandboxStep | null) => {
      const seq = ++reqSeqRef.current;
      setAnalysisError(null);
      sandboxMutation.mutate(
        {
          targetFen,
          lastStep: lastStep
            ? {
                uci: lastStep.uci,
                san: lastStep.san,
                mover: lastStep.mover,
                fenBefore: lastStep.fenBefore,
                fenAfter: lastStep.fenAfter,
                legalMovesBefore: lastStep.legalMovesBefore,
              }
            : null,
        },
        {
          onSuccess(data) {
            if (seq === reqSeqRef.current) {
              setAnalysis(data);
            }
          },
          onError(err) {
            if (seq === reqSeqRef.current) {
              setAnalysisError(err instanceof Error ? err.message : 'Không phân tích được biến');
            }
          },
        },
      );
    },
    [sandboxMutation],
  );

  const enterSandbox = useCallback(
    (anchorPos: Position | string, anchorLabel: string, beforeOpp: boolean) => {
      const explorer = new SandboxExplorer(anchorPos, anchorLabel);
      explorerRef.current = explorer;
      setActive(true);
      setAnchoredBeforeOpp(beforeOpp);
      setAnalysis(null);
      setSnapshot(buildSnapshot(explorer));
      requestAnalysis(explorer.getCurrentFen(), null);
    },
    [requestAnalysis],
  );

  const exitSandbox = useCallback(() => {
    reqSeqRef.current++;
    explorerRef.current = null;
    setActive(false);
    setAnchoredBeforeOpp(false);
    setAnalysis(null);
    setAnalysisError(null);
    setSnapshot(null);
  }, []);

  const playMove = useCallback(
    (move: Move) => {
      const explorer = explorerRef.current;
      if (!explorer) return;
      const step = explorer.playMove(move);
      if (!step) return;
      playSound('move-self');
      setSnapshot(buildSnapshot(explorer));
      requestAnalysis(explorer.getCurrentFen(), step);
    },
    [playSound, requestAnalysis],
  );

  const playUci = useCallback(
    (uci: string) => {
      const explorer = explorerRef.current;
      if (!explorer) return;
      const step = explorer.playUci(uci);
      if (!step) return;
      playSound('move-self');
      setSnapshot(buildSnapshot(explorer));
      requestAnalysis(explorer.getCurrentFen(), step);
    },
    [playSound, requestAnalysis],
  );

  const stepBack = useCallback(() => {
    const explorer = explorerRef.current;
    if (!explorer || !explorer.canStepBack()) return;
    explorer.stepBack();
    setSnapshot(buildSnapshot(explorer));
    requestAnalysis(explorer.getCurrentFen(), explorer.getLastPlayedStep());
  }, [requestAnalysis]);

  const stepForward = useCallback(() => {
    const explorer = explorerRef.current;
    if (!explorer || !explorer.canStepForward()) return;
    explorer.stepForward();
    playSound('move-self');
    setSnapshot(buildSnapshot(explorer));
    requestAnalysis(explorer.getCurrentFen(), explorer.getLastPlayedStep());
  }, [playSound, requestAnalysis]);

  const resetToAnchor = useCallback(() => {
    const explorer = explorerRef.current;
    if (!explorer) return;
    explorer.resetToAnchor();
    setSnapshot(buildSnapshot(explorer));
    requestAnalysis(explorer.getCurrentFen(), null);
  }, [requestAnalysis]);

  const retryAnalysis = useCallback(() => {
    const explorer = explorerRef.current;
    if (!explorer) return;
    requestAnalysis(explorer.getCurrentFen(), explorer.getLastPlayedStep());
  }, [requestAnalysis]);

  return {
    active,
    anchoredBeforeOpp,
    snapshot,
    currentPosition: snapshot?.currentPosition ?? null,
    lastStep: snapshot?.lastStep ?? null,
    analysis,
    isAnalyzing: sandboxMutation.isPending,
    analysisError,
    enterSandbox,
    exitSandbox,
    playMove,
    playUci,
    stepBack,
    stepForward,
    resetToAnchor,
    retryAnalysis,
  };
}
