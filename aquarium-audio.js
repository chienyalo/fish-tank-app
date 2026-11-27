// Original synthesized soundscape: soft marimba phrases over filtered aquarium water.
export function createAquariumSound(context){
 const seconds=48,rate=context.sampleRate,buffer=context.createBuffer(2,seconds*rate,rate),left=buffer.getChannelData(0),right=buffer.getChannelData(1);let brown=0;
 for(let i=0;i<left.length;i++){brown=(brown+(Math.random()*2-1)*.015)/1.018;const water=brown*(.07+.015*Math.sin(i/rate*.55));left[i]=water;right[i]=water*.95;}
 // Four-bar A phrase, its answer, then a gentle return. Beat = 0.75 s (80 BPM).
 const melody=[
 [0,67,1],[1,72,.5],[1.5,74,.5],[2,76,1],[3,74,1],[4,72,1.5],[5.5,69,.5],[6,67,2],
 [8,69,1],[9,72,.5],[9.5,74,.5],[10,76,1],[11,79,1],[12,76,2],[14,74,1],[15,72,1],
 [16,67,1],[17,72,.5],[17.5,74,.5],[18,76,1],[19,74,1],[20,72,1.5],[21.5,69,.5],[22,67,2],
 [24,65,1],[25,69,1],[26,72,1],[27,74,1],[28,71,2],[30,72,2]
 ];
 function strike(midi,onset,duration,volume,pan){const frequency=440*2**((midi-69)/12),length=Math.min(duration+.8,seconds-onset);for(let j=0;j<length*rate;j++){const t=j/rate,attack=1-Math.exp(-t*170),release=Math.exp(-Math.max(0,t-duration)*7),note=attack*release*(Math.sin(2*Math.PI*frequency*t)*Math.exp(-t*1.8)+.22*Math.sin(2*Math.PI*frequency*4*t)*Math.exp(-t*7)+.055*Math.sin(2*Math.PI*frequency*9.2*t)*Math.exp(-t*13))*volume,index=Math.floor(onset*rate)+j;if(index<left.length){left[index]+=note*(1-pan);right[index]+=note*(1+pan);}}}
 for(let repeat=0;repeat<2;repeat++)for(const [beat,midi,duration]of melody)strike(midi,(repeat*32+beat)*.75+.08,duration*.75,.14,.12*Math.sin(beat));
 const chords=[[48,55,60,64],[45,52,57,60],[53,60,65,69],[55,62,65,71]];
 for(let bar=0;bar<16;bar++){const chord=chords[Math.floor(bar/2)%4];strike(chord[0],bar*3+.08,1.5,.055,-.25);for(let step=1;step<4;step++)strike(chord[step],bar*3+step*.75+.08,.8,.035,.25);}
 // Quiet bubbles, spaced irregularly; no sharp clicks at either end.
 for(let n=0;n<85;n++){const onset=Math.random()*(seconds-.3),f=500+Math.random()*650;for(let j=0;j<rate*.14;j++){const t=j/rate,k=Math.floor(onset*rate)+j,v=Math.sin(2*Math.PI*(f*t+650*t*t))*Math.sin(Math.PI*t/.14)*Math.exp(-t*35)*.002;if(k<left.length){left[k]+=v;right[k]+=v*.7;}}}
 const fade=Math.floor(rate*.12);for(let i=0;i<fade;i++){const factor=i/fade;for(const channel of [left,right]){channel[i]*=factor;channel[channel.length-1-i]*=factor;}}
 const source=context.createBufferSource(),master=context.createGain(),delay=context.createDelay(1),feedback=context.createGain(),wet=context.createGain();source.buffer=buffer;source.loop=true;master.gain.value=0;delay.delayTime.value=.37;feedback.gain.value=.22;wet.gain.value=.2;source.connect(master);source.connect(delay);delay.connect(feedback).connect(delay);delay.connect(wet).connect(master);master.connect(context.destination);source.start();return master;
}
