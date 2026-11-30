"""Disposable PPO feasibility test; not the final project implementation."""
import json, os, sys, subprocess, time
import numpy as np
import torch
import gymnasium as gym
from stable_baselines3 import PPO
from stable_baselines3.common.vec_env import VecEnv
from stable_baselines3.common.callbacks import BaseCallback

ROOT=os.path.dirname(os.path.abspath(__file__))
torch.set_num_threads(1)

class RacerVec(VecEnv):
    def __init__(self,n=16,training=True,seed=1):
        self.process=subprocess.Popen(['node',ROOT+'/server.cjs',str(n),'train' if training else 'eval',str(seed)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
        super().__init__(n,gym.spaces.Box(-1,1,(7,),np.float32),gym.spaces.Discrete(9))
    def request(self,value):
        self.process.stdin.write(json.dumps(value)+'\n');self.process.stdin.flush()
        text=self.process.stdout.readline()
        if not text: raise RuntimeError('Simulation process ended')
        return json.loads(text)
    def reset(self):
        return np.asarray(self.request({'cmd':'reset'})['obs'],dtype=np.float32)
    def step_async(self,actions):self.actions=actions
    def step_wait(self):
        out=self.request({'cmd':'step','actions':np.asarray(self.actions).tolist()})
        infos=[x['info'] for x in out]
        for i in infos:
            if 'terminal_observation' in i:i['terminal_observation']=np.array(i['terminal_observation'],np.float32)
        return np.asarray([x['obs'] for x in out],np.float32),np.asarray([x['reward'] for x in out],np.float32),np.asarray([x['done'] for x in out]),infos
    def close(self):
        self.process.terminate();self.process.wait()
    def get_attr(self,attr_name,indices=None):
        if attr_name=='render_mode':return [None]*self.num_envs
        raise AttributeError(attr_name)
    def set_attr(self,*args,**kwargs):raise NotImplementedError
    def env_method(self,*args,**kwargs):raise NotImplementedError
    def env_is_wrapped(self,*args,**kwargs):return [False]*self.num_envs

def evaluate(model,e):
    obs=e.reset()
    for _ in range(2402):
        act,_=model.predict(obs,deterministic=True)
        obs,reward,done,info=e.step(act)
        if done[0]:
            m=info[0];m.pop('terminal_observation',None)
            return m
    raise RuntimeError('Evaluation did not finish')

class Eval(BaseCallback):
    def __init__(self,e,seed):super().__init__();self.e=e;self.seed=seed;self.best=float('inf');self.started=time.time()
    def _on_step(self):
        if self.n_calls%8192==0:
            m=evaluate(self.model,self.e)
            print(json.dumps({'kind':'eval','seed':self.seed,'steps':self.num_timesteps,'wall_seconds':time.time()-self.started,'metrics':m}),flush=True)
            if m['completed'] and m['elapsed']<self.best:
                self.best=m['elapsed'];self.model.save(ROOT+f'/ppo-best-{self.seed}')
        return True

for seed in map(int,sys.argv[1].split(',')):
    env=RacerVec(16,True,seed);ev=RacerVec(1,False,seed)
    model=PPO('MlpPolicy',env,policy_kwargs={'net_arch':dict(pi=[64,64],vf=[64,64])},n_steps=256,batch_size=256,n_epochs=5,learning_rate=3e-4,gamma=.995,gae_lambda=.95,ent_coef=.01,verbose=0,seed=seed,device='cpu')
    print(json.dumps({'kind':'initial','seed':seed,'metrics':evaluate(model,ev)}),flush=True)
    callback=Eval(ev,seed)
    model.learn(total_timesteps=int(sys.argv[2]),callback=callback)
    model.save(ROOT+f'/ppo-final-{seed}')
    print(json.dumps({'kind':'final','seed':seed,'steps':model.num_timesteps,'wall_seconds':time.time()-callback.started,'metrics':evaluate(model,ev)}),flush=True)
    env.close();ev.close()
