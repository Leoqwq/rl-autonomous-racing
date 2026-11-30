// A candidate is accepted only if the original game simulator verifies its stopping plan.
(function (root) {
  function guardedAction(env, proposal) {
    if (env.canBrakeAfter(proposal).safe) return proposal;
    const order = [3, 0, 6, 4, 1, 7, 2, 8, 5, env.brakingAction()];
    for (const candidate of new Set(order)) {
      if (candidate !== proposal && env.canBrakeAfter(candidate).safe) return candidate;
    }
    throw Error('The verified stop was lost before the lap ended');
  }

  function accelerationProposal(action) {
    return 3 * Math.floor(action / 3);
  }

  const api = {guardedAction, accelerationProposal};
  if (typeof module !== 'undefined') module.exports = api;
  else root.RacerGuard = api;
})(globalThis);
