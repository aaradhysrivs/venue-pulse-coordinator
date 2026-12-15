import { useCallback, useEffect, useRef, useState } from "react";
import {
  adjustStaff as adjustStaffIn,
  approve as approveIn,
  claimAttendeeVoucher as claimVoucherIn,
  createInitialState,
  createRng,
  dismiss as dismissIn,
  reportVolunteerSignal as reportSignalIn,
  setLambda as setLambdaIn,
  step,
  transferStaff as transferStaffIn,
  triggerChaosScenario as triggerChaosIn,
  type ChaosScenario,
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
  const transferStaff = useCallback(
    (fromId: string | null, toId: string, count = 1) =>
      setState((s) => transferStaffIn(s, fromId, toId, count)),
    [],
  );
  const setLambda = useCallback(
    (nodeId: string, value: number) => setState((s) => setLambdaIn(s, nodeId, value)),
    [],
  );
  const claimVoucher = useCallback(
    (diversionId: number) => setState((s) => claimVoucherIn(s, diversionId)),
    [],
  );
  const reportSignal = useCallback(
    (nodeId: string, signal: "overflow" | "scanner_lag" | "clear") =>
      setState((s) => reportSignalIn(s, nodeId, signal)),
    [],
  );
  const triggerChaos = useCallback(
    (scenario: ChaosScenario) => setState((s) => triggerChaosIn(s, scenario)),
    [],
  );
  const reset = useCallback(() => setState(createInitialState()), []);
  const toggle = useCallback(() => setRunning((value) => !value), []);

  return {
    state,
    running,
    toggle,
    approve,
    dismiss,
    adjustStaff,
    transferStaff,
    setLambda,
    claimVoucher,
    reportSignal,
    triggerChaos,
    reset,
  };
}