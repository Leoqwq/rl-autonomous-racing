from pathlib import Path
source=Path(__file__).with_name('train.py').read_text()
exec(source[:source.index('for seed in map')])
for seed in [11,12,13]:
    path=Path(ROOT+f'/ppo-best-{seed}.zip')
    if not path.exists():continue
    e=RacerVec(1,False,seed)
    m=PPO.load(str(path),device='cpu')
    runs=[]
    for repeat in range(3):
        obs=e.reset();counts=[0]*9
        for _ in range(2402):
            action,_=m.predict(obs,deterministic=True);counts[int(action[0])]+=1
            obs,rew,done,info=e.step(action)
            if done[0]:
                result=info[0];result.pop('terminal_observation',None)
                result['action_counts']=counts;runs.append(result);break
        else:raise RuntimeError('No terminal state')
    print(json.dumps({'seed':seed,'reloaded_runs':runs,'identical':all(x==runs[0] for x in runs)}),flush=True)
    e.close()
# Independent ideal no-loss speed integration in original world units.
speed=0.;distance=0.;frames=0;dt=1/60
while distance<1341000:
    distance+=speed*dt
    speed=min(12000,speed+(12000/5)*dt)
    frames+=1
print(json.dumps({'ideal_no_loss_lower_bound_seconds':frames*dt,'frames':frames,'distance':distance}),flush=True)
