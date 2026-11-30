// Inference for exported two-layer tanh actors. No training or recorded action playback.
(function(root){
function predict(policy, observation) {
 if(policy.format!=='racer-tanh-mlp-v1'||observation.length!==policy.observation_size)throw Error('Unsupported policy/input');
 let values=observation.map(Math.fround);
 for(let layerIndex=0;layerIndex<policy.layers.length;layerIndex++) {
  const layer=policy.layers[layerIndex];
  values=layer.weights.map((weights,index)=>{
   let sum=layer.bias[index];
   for(let i=0;i<weights.length;i++)sum+=weights[i]*values[i];
   return layerIndex<policy.layers.length-1?Math.tanh(sum):sum;
  });
 }
 // Softmax is unnecessary for deterministic argmax. JS uses double precision;
 // full-trajectory parity tests guard against action changes near a numerical tie.
 let action=0;for(let i=1;i<values.length;i++)if(values[i]>values[action])action=i;
 return action;
}
if(typeof module!=='undefined')module.exports={predict};else root.RacerPolicy={predict};
})(globalThis);
