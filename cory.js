import * as T from './three.module.js';
// Display behaviour parameters, not measured biological timings.
export function createCory({root,tankEnvironment,peers=[],index=0,random=Math.random,onEat=()=>{}}){
 const g=new T.Group();g.visible=false;g.scale.setScalar(.88+index*.035);root.add(g);
 const cream=new T.MeshStandardMaterial({color:0xd8d5bf,roughness:.65}),black=new T.MeshStandardMaterial({color:0x292b2a,roughness:.48}),fin=new T.MeshStandardMaterial({color:0xc4c8bc,transparent:true,opacity:.5,side:T.DoubleSide,depthWrite:false});
 function ell(m,x,y,z,a,b,c){const o=new T.Mesh(new T.SphereGeometry(1,18,12),m);o.position.set(x,y,z);o.scale.set(a,b,c);g.add(o);return o;}
 // Continuous armored silhouette: high shoulders, blunt sloping snout and slim tail stock.
 const profile=[[-.36,.11,.033,.035],[-.27,.12,.055,.052],[-.15,.145,.103,.085],[0,.16,.143,.112],[.14,.155,.136,.115],[.25,.115,.095,.094],[.32,.075,.044,.058],[.34,.067,.018,.025]],pos=[],colors=[],uv=[],idx=[],rings=32;
 for(let j=0;j<profile.length;j++){const [x,cy,ry,rz]=profile[j];for(let k=0;k<=rings;k++){const angle=k/rings*Math.PI*2,y=cy+Math.cos(angle)*ry,z=Math.sin(angle)*rz;pos.push(x,y,z);uv.push(j/(profile.length-1),k/rings);let color=new T.Color(0xd6c49c).lerp(new T.Color(0xf0ead8),Math.max(0,-Math.cos(angle)));const eyeMask=x>.13&&x<.27&&y>.055,tailMark=x<-.23&&x>-.34;if(eyeMask||tailMark)color.set(0x292c2a);else{const grain=(Math.sin(x*417+angle*93)*Math.cos(angle*57-x*183)+1)*.5;color.multiplyScalar(.91+grain*.13);}colors.push(color.r,color.g,color.b);}}
 for(let j=0;j<profile.length-1;j++)for(let k=0;k<rings;k++){const n=j*(rings+1)+k;idx.push(n,n+1,n+rings+1,n+1,n+rings+2,n+rings+1);}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(idx);geo.computeVertexNormals();const body=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.52,metalness:.08,side:T.DoubleSide}));g.add(body);
 for(const side of [-1,1]){ell(black,.223,.157,side*.095,.032,.033,.017);ell(new T.MeshStandardMaterial({color:0x070b0e,roughness:.12}),.23,.158,side*.108,.021,.023,.008);ell(cream,.237,.171,side*.114,.006,.007,.003);
 // Two staggered rows of subtle curved armor seams.
 for(let j=0;j<10;j++){const x=-.22+j*.037,r=.065+.04*Math.sin((j+1)/11*Math.PI);for(const row of [0,1]){const points=[];for(let k=0;k<=8;k++){const t=k/8;points.push(new T.Vector3(x+.013*Math.sin(t*Math.PI),.105+row*.072+t*.065,side*(r+.009*Math.sin(t*Math.PI))));}g.add(new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:0x82785c,transparent:true,opacity:.32})));}}
 for(let j=0;j<3;j++){const curve=new T.QuadraticBezierCurve3(new T.Vector3(.32,.045,side*.022),new T.Vector3(.37,.017,side*(.035+j*.012)),new T.Vector3(.35-j*.018,-.008,side*(.045+j*.018)));g.add(new T.Line(new T.BufferGeometry().setFromPoints(curve.getPoints(10)),new T.LineBasicMaterial({color:0xe2dfcd})));}}
 function blade(points,m){const shape=new T.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));const o=new T.Mesh(new T.ShapeGeometry(shape),m);g.add(o);return o;}
 blade([[-.12,.25],[-.13,.44],[.095,.27]],black);const tail=blade([[-.35,.12],[-.52,.29],[-.485,.12],[-.52,-.015]],fin);
 for(let j=0;j<10;j++){const t=j/9;const ray=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(-.35,.12,.001),new T.Vector3(-.505+.02*Math.sin(t*Math.PI),-.005+t*.28,.001)]),new T.LineBasicMaterial({color:0xdad7c4,transparent:true,opacity:.65}));tail.add(ray);}
 const fins=[];for(const side of [-1,1]){const o=ell(fin,.12,.055,side*.13,.11,.009,.075);o.rotation.y=side*.45;fins.push(o);}
 const p=g.position;p.set(-2.7+index*.9,0,1.65);let heading=random()*6.28,goal=p.clone(),decision=0,rest=0,cooldown=0,phase=random()*6.28;const state={g,eaten:0,step};
 function step(dt,{time=0,scare=null}={}){cooldown=Math.max(0,cooldown-dt);let target=null,nearest=2.3;
 for(const f of tankEnvironment.getEdibleFoods({kind:'sinking',settled:true})){const d=p.distanceTo(f.m.position);if(d<nearest){nearest=d;target=f;}}
 if(time>decision){goal.set((random()-.5)*8,0,1.15+random()*.9);if(random()<.45&&peers.length>1){const other=peers[Math.floor(random()*peers.length)];goal.copy(other.g.position);goal.x+=(random()-.5)*1.1;goal.z+=(random()-.5)*.6;}decision=time+3+random()*5;rest=time+random()*1.8;}
 if(target)goal.copy(target.m.position);let dx=goal.x-p.x,dz=goal.z-p.z;
 for(const ob of tankEnvironment.getObstacles()){const d=Math.hypot(p.x-ob.p.x,p.z-ob.p.z);if(d<ob.r+.28&&Math.abs(ob.p.y-tankEnvironment.getGroundY(p.x,p.z))<ob.r+.2){dx+=(p.x-ob.p.x)*4;dz+=(p.z-ob.p.z)*4;}}
 for(const other of peers){if(other===state)continue;const q=other.g.position,d=p.distanceTo(q);if(d<.6){dx+=(p.x-q.x)*2;dz+=(p.z-q.z)*2;}}
 const frightened=Boolean(scare&&scare.strength>.2&&scare.p&&p.distanceTo(scare.p)<2);if(frightened){dx=p.x-scare.p.x;dz=p.z-scare.p.z;}
 const angle=Math.atan2(-dz,dx),turn=Math.atan2(Math.sin(angle-heading),Math.cos(angle-heading));heading+=T.MathUtils.clamp(turn,-dt*1.8,dt*1.8);const moving=frightened||target||time>rest&&Math.hypot(dx,dz)>.18,speed=frightened?.65:target?.24:.14;
 if(moving){p.x=T.MathUtils.clamp(p.x+Math.cos(heading)*speed*dt,-4.3,4.3);p.z=T.MathUtils.clamp(p.z-Math.sin(heading)*speed*dt,-2,2.05);}p.y=tankEnvironment.getGroundY(p.x,p.z)+.018;g.rotation.set(0,heading,target&&nearest<.45?-.12:0);phase+=dt*(moving?11:3);tail.rotation.y=Math.sin(phase)*(moving?.16:.04);fins.forEach((f,i)=>f.rotation.x=Math.sin(phase+i)*.13);
 if(target&&nearest<.36&&cooldown===0&&tankEnvironment.consumeFood(target)){state.eaten++;cooldown=3+random()*4;rest=time+2;onEat();}
 }return state;
}
