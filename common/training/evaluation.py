"""Fixed-start, deterministic evaluation. Failure never receives a valid lap time."""
def evaluate(model, env, capture=False, scenario_seed=None):
    obs = env.reset() if scenario_seed is None else env.reset(scenario_seed=scenario_seed)
    trace = []
    for _ in range(2401):
        action, _ = model.predict(obs, deterministic=True)
        before = obs[0].tolist()
        obs, _, done, infos = env.step(action)
        info = dict(infos[0])
        info.pop('terminal_observation', None)
        if capture:
            trace.append({'observation': before, 'action': int(action[0]), 'info': info})
        if done[0]:
            return {**info, 'valid_lap_seconds': info['elapsed'] if info['completed'] else None}, trace
    raise RuntimeError('Environment exceeded its documented timeout')
