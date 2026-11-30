"""SB3 vector environment. Node owns physics; Python owns policy optimization."""
from pathlib import Path
import json
import subprocess
import numpy as np
import gymnasium as gym
from stable_baselines3.common.vec_env import VecEnv

ROOT = Path(__file__).resolve().parents[2]

class RacerVec(VecEnv):
    def __init__(self, n=16, training=True, seed=1, traffic_count=0, reward_profile="original"):
        self.process = subprocess.Popen(
            ['node', str(ROOT/'common/simulation/server.cjs'), str(n), 'train' if training else 'eval', str(seed), str(traffic_count), "1", reward_profile],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
        self.pending_seed = None
        super().__init__(n, gym.spaces.Box(-1, 1, (23 if traffic_count else 7,), np.float32), gym.spaces.Discrete(9))

    def request(self, value):
        self.process.stdin.write(json.dumps(value)+'\n')
        self.process.stdin.flush()
        line = self.process.stdout.readline()
        if not line:
            raise RuntimeError('Node simulation stopped; check terminal errors and Node installation')
        response = json.loads(line)
        if isinstance(response, dict) and 'error' in response:
            raise ValueError(response['error'])
        return response

    def reset(self, scenario_seed=None):
        request = {'cmd': 'reset'}
        if scenario_seed is not None:
            request['scenarioSeed'] = int(scenario_seed)
        if self.pending_seed is not None:
            request['seed'] = self.pending_seed
            self.pending_seed = None
        return np.asarray(self.request(request)['obs'], dtype=np.float32)

    def seed(self, seed=None):
        self.pending_seed = int(seed if seed is not None else np.random.SeedSequence().entropy) % (2**32)
        return [self.pending_seed+i for i in range(self.num_envs)]

    def step_async(self, actions):
        self.actions = np.asarray(actions).tolist()

    def step_wait(self):
        out = self.request({'cmd': 'step', 'actions': self.actions})
        infos = [x['info'] for x in out]
        for info in infos:
            if 'terminal_observation' in info:
                info['terminal_observation'] = np.asarray(info['terminal_observation'], np.float32)
        return (np.asarray([x['obs'] for x in out], np.float32),
                np.asarray([x['reward'] for x in out], np.float32),
                np.asarray([x['done'] for x in out], bool), infos)

    def close(self):
        if self.process.poll() is None:
            self.process.terminate()
            self.process.wait(timeout=5)
        self.process.stdin.close()
        self.process.stdout.close()

    def get_attr(self, attr_name, indices=None):
        if attr_name == 'render_mode':
            return [None]*len(self._get_indices(indices))
        raise AttributeError(attr_name)

    def set_attr(self, *args, **kwargs):
        raise NotImplementedError('Fixed simulation configuration; use reset/step')

    def env_method(self, *args, **kwargs):
        raise NotImplementedError('Fixed simulation configuration; use reset/step')

    def env_is_wrapped(self, wrapper_class, indices=None):
        return [False]*len(self._get_indices(indices))
