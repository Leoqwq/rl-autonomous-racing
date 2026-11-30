import sys
import unittest
from pathlib import Path
import numpy as np
import torch
sys.path.insert(0, str(Path(__file__).resolve().parents[3]/'common/training'))
from racer_env import RacerVec
from stable_baselines3 import PPO

class BridgeTests(unittest.TestCase):
    def test_timeout_preserves_terminal_observation_and_autoresets(self):
        env = RacerVec(1, False)
        try:
            original = env.reset()
            for _ in range(2400):
                obs, reward, done, info = env.step([4])
            self.assertTrue(done[0])
            self.assertTrue(info[0]['TimeLimit.truncated'])
            self.assertFalse(info[0]['completed'])
            self.assertEqual(info[0]['elapsed'], 240)
            self.assertEqual(info[0]['terminal_observation'].dtype, np.float32)
            np.testing.assert_array_equal(obs, original)
            self.assertFalse(env.step([4])[2][0])
        finally:
            env.close()

    def test_seeded_random_starts_and_protocol_error_recovery(self):
        env = RacerVec(2, True)
        try:
            env.seed(123); first = env.reset()
            self.assertEqual(first.shape, (2,7))
            self.assertTrue(env.observation_space.contains(first[0]))
            env.seed(123); np.testing.assert_array_equal(env.reset(), first)
            with self.assertRaises(ValueError):
                env.request({'cmd':'step','actions':[99,0]})
            np.testing.assert_array_equal(env.step([4,4])[0], first)
        finally:
            env.close()

    def test_smoke_training_changed_parameters_and_checkpoint_loads(self):
        trained = PPO.load('stages/01-no-traffic/runs/smoke-seed42/final.zip', device='cpu')
        env = RacerVec(16, True, 42)
        try:
            original = PPO('MlpPolicy', env, policy_kwargs={'net_arch':dict(pi=[64,64],vf=[64,64])},
                n_steps=256,batch_size=256,n_epochs=5,learning_rate=3e-4,gamma=.995,
                gae_lambda=.95,ent_coef=.01,seed=42,device='cpu')
            self.assertEqual(trained.num_timesteps,4096)
            self.assertTrue(any(not torch.equal(a,b) for a,b in zip(original.policy.parameters(),trained.policy.parameters())))
            action,_=trained.predict(env.reset(),deterministic=True)
            self.assertTrue(np.all((0<=action)&(action<9)))
        finally:
            env.close()

if __name__=='__main__':
    torch.set_num_threads(1)
    unittest.main()
