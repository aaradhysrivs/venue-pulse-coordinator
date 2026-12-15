import { useCallback, useEffect, useRef, useState } from "react";
import {
  adjustStaff as adjustStaffIn,
  approve as approveIn,
  createInitialState,
  createRng,
  dismiss as dismissIn,
  setLambda as setLambdaIn,
  step,
} from "@/lib/crowd/simulation";

const TICK_MS = 2000;

/** Runs the simulated live venue feed in the browser. */
export function useCrowdSim() {
  const [state, setState] = useState(createInitialState);
  const [running, setRunning] = useState(true);
  const rng = useRef<(() => number) | null>(null);

  useEffect(() => {
    if (!running) return;
    const next = (rng.current ??= createRng(Date.now()));
    const id = window.setInterval(() => setState((current) => step(current, next)), TICK_MS);
    return () => window.clearInterval(id);
  }, [running]);

  const approve = useCallback((nodeId: string) => setState((s) => approveIn(s, nodeId)), []);
  const dismiss = useCallback((nodeId: string) => setState((s) => dismissIn(s, nodeId)), []);
  const adjustStaff = useCallback(
    (nodeId: string, delta: number) => setState((s) => adjustStaffIn(s, nodeId, delta)),
    [],
  );
  const setLambda = useCallback(
    (nodeId: string, value: number) => setState((s) => setLambdaIn(s, nodeId, value)),
    [],
  );
  const toggle = useCallback(() => setRunning((value) => !value), []);

  return { state, running, toggle, approve, dismiss, adjustStaff, setLambda };
}
