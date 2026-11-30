"""Derive stage-one tables and plots solely from preserved run logs."""
from pathlib import Path
import csv,json
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
R=Path(__file__).resolve().parents[1];S=R/'stages/01-no-traffic';O=S/'reports';F=O/'figures';F.mkdir(parents=True,exist_ok=True)
sources=[('q-1m',S/'archive/feasibility/results.jsonl'),('q-10m',S/'archive/feasibility/results-10m.jsonl'),('ppo-short',S/'archive/feasibility/ppo-results.jsonl'),('ppo-long',S/'archive/feasibility/ppo-long-results.jsonl'),('ppo-baseline',S/'runs/baseline-seed12/metrics.jsonl'),('ppo-smoke',S/'runs/smoke-seed42/metrics.jsonl')]
allrows=[];groups={};summaries=[]
for group,path in sources:
 rows=[json.loads(x) for x in path.read_text().splitlines() if x.strip()]
 groups[group]=rows
 seeds=sorted({x.get('seed',12 if group=='ppo-baseline' else 42) for x in rows if 'metrics' in x})
 for seed in seeds:
  rr=[x for x in rows if 'metrics' in x and x.get('seed',12 if group=='ppo-baseline' else 42)==seed]
  good=[x for x in rr if x['metrics']['completed']]
  best=min(good,key=lambda x:x['metrics']['elapsed']) if good else None
  last=rr[-1]
  summaries.append({'group':group,'seed':seed,'steps':last.get('steps',0),'first_success_step':good[0].get('steps',0) if good else None,'best_step':best.get('steps',0) if best else None,'best_seconds':best['metrics']['elapsed'] if best else None,'final_completed':last['metrics']['completed'],'final_seconds':last['metrics']['elapsed'] if last['metrics']['completed'] else None,'final_progress':last['metrics']['progress'],'wall_seconds':last.get('wall_seconds',last.get('seconds'))})
 for row in rows:
  if 'metrics' not in row:continue
  m=row['metrics'];allrows.append({'group':group,'seed':row.get('seed',12 if group=='ppo-baseline' else 42),'kind':row.get('kind',row.get('type')),'steps':row.get('steps',0),'completed':m['completed'],'valid_lap_seconds':m['elapsed'] if m['completed'] else '', 'elapsed_seconds':m['elapsed'],'progress':m['progress'],'offroad_seconds':m['offroad'],'setback_steps':m['collisions'],'wall_seconds':row.get('wall_seconds',row.get('seconds','')),'source':str(path.relative_to(R))})
with (O/'evaluation-records.csv').open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(allrows[0]));w.writeheader();w.writerows(allrows)
(O/'run-summary.json').write_text(json.dumps(summaries,indent=2)+'\n')
plt.rcParams.update({'font.size':10,'axes.spines.top':False,'axes.spines.right':False,'axes.grid':True,'grid.alpha':.2,'figure.facecolor':'white'})
colors=['#217b8b','#d28a24','#7852a1']
for group in ['q-10m','ppo-short','ppo-long','ppo-baseline']:
 fig,axs=plt.subplots(2,1,figsize=(9,4.7),sharex=True,layout='constrained',gridspec_kw={'height_ratios':[1,1.25]})
 seeds=sorted({x['seed'] for x in allrows if x['group']==group})
 for i,seed in enumerate(seeds):
  rr=[r for r in allrows if r['group']==group and r['seed']==seed];x=[r['steps']/1e6 for r in rr]
  axs[0].plot(x,[min(1,r['progress']) for r in rr],'-o',markersize=3,color=colors[i],label=f'Seed {seed}')
  # Failed evaluations are marked in a separate band, never plotted as lap times.
  vals=[r['valid_lap_seconds'] if r['completed'] else float('nan') for r in rr]
  axs[1].plot(x,vals,'-o',markersize=3,color=colors[i])
  fail_y=410 if group=='q-10m' else 250
  axs[1].scatter([r['steps']/1e6 for r in rr if not r['completed']],[fail_y for r in rr if not r['completed']],marker='x',s=22,color=colors[i])
 axs[0].set_ylabel('Lap progress');axs[0].set_ylim(-.03,1.08);axs[0].legend(loc='lower right',ncol=3)
 axs[1].set_ylabel('Valid lap time (s)');axs[1].set_xlabel('Training interactions (millions)')
 axs[1].axhline(114.2666666667,color='#64748b',linestyle='--',linewidth=1)
 axs[1].text(.01,.94,'× = incomplete evaluation (separate marker band)',transform=axs[1].transAxes,fontsize=8,va='top')
 axs[1].set_ylim(100,440 if group=='q-10m' else 275)
 fig.savefig(F/f'{group}.png',dpi=180);plt.close(fig)
print('Exported',len(allrows),'evaluation records and',len(summaries),'run summaries.')
# Compact single-panel Q-learning chart remains readable on the denser exploration page.
fig,ax=plt.subplots(figsize=(9,2.5),layout='constrained')
for i,seed in enumerate([1,2,3]):
 rr=[r for r in allrows if r['group']=='q-10m' and r['seed']==seed]
 ax.plot([r['steps']/1e6 for r in rr],[r['valid_lap_seconds'] if r['completed'] else float('nan') for r in rr],'-o',markersize=3,color=colors[i],label=f'Seed {seed}')
 ax.scatter([r['steps']/1e6 for r in rr if not r['completed']],[410 for r in rr if not r['completed']],marker='x',s=18,color=colors[i])
ax.set(xlabel='Training interactions (millions)',ylabel='Valid lap time (s)',ylim=(250,440))
ax.legend(loc='lower left',ncol=3,fontsize=9)
ax.text(.01,.97,'× = incomplete evaluation (separate marker band)',transform=ax.transAxes,fontsize=9,va='top')
fig.savefig(F/'q-10m.png',dpi=180);plt.close(fig)
