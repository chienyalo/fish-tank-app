// Shared footprint test for planning, spawning, and movement.
export function shrimpBlocked(x,z,obstacles,height){const y=height(x,z)+.07,margin=.085;return obstacles.some(o=>{const shape=o.shrimpShape;if(shape){const c=Math.cos(shape.yaw),s=Math.sin(shape.yaw),dx=x-o.p.x,dz=z-o.p.z,lx=dx*c-dz*s,lz=dx*s+dz*c,dy=(y-o.p.y)/shape.sy;if(Math.abs(dy)>=1)return false;const k=Math.sqrt(1-dy*dy);return (lx/(shape.sx*k+margin))**2+(lz/(shape.sz*k+margin))**2<1;}const r=o.shrimpRadius??o.r,dy=y-o.p.y;return Math.abs(dy)<r&&Math.hypot(x-o.p.x,z-o.p.z)<Math.sqrt(r*r-dy*dy)+margin;});}
export function planShrimpRoute(position,goal,obstacles,height){
 const step=.12,nx=76,nz=37,x0=-4.5,z0=-2.16,point=i=>({x:x0+i%nx*step,z:z0+Math.floor(i/nx)*step});
 const open=new Uint8Array(nx*nz);for(let i=0;i<open.length;i++){const p=point(i);open[i]=!shrimpBlocked(p.x,p.z,obstacles,height);}
 const nearest=(p,indices)=>{let best=-1,d=Infinity;for(const i of indices){if(!open[i])continue;const q=point(i),r=(p.x-q.x)**2+(p.z-q.z)**2;if(r<d){d=r;best=i;}}return best;};
 const all=Array.from(open.keys()),start=nearest(position,all);if(start<0)return [];
 const parent=new Int32Array(open.length).fill(-1),queue=[start];parent[start]=start;
 for(let head=0;head<queue.length;head++){const i=queue[head];for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]]){const x=i%nx+dx,z=Math.floor(i/nx)+dz;if(x<0||x>=nx||z<0||z>=nz)continue;const j=z*nx+x;if(!open[j]||parent[j]!==-1)continue;const a=point(i),b=point(j);if(shrimpBlocked((a.x+b.x)/2,(a.z+b.z)/2,obstacles,height))continue;parent[j]=i;queue.push(j);}}
 let end=nearest(goal,queue);if(end===start&&queue.length>1)end=queue.reduce((best,i)=>{const a=point(i),b=point(best);return Math.hypot(a.x-position.x,a.z-position.z)>Math.hypot(b.x-position.x,b.z-position.z)?i:best;},start);
 const route=[];for(let i=end;i!==start;i=parent[i])route.push(point(i));route.push(point(start));route.reverse();route.escape=shrimpBlocked(position.x,position.z,obstacles,height);return route;
}
export function safeShrimpPosition(preferred,obstacles,height,occupied=[]){const route=planShrimpRoute(preferred,{x:0,z:2},obstacles,height);const candidates=[...route];for(let z=1.95;z>=-2;z-=.15)for(let x=-4.35;x<=4.35;x+=.15)candidates.push({x,z});return candidates.find(p=>!shrimpBlocked(p.x,p.z,obstacles,height)&&occupied.every(q=>Math.hypot(p.x-q.x,p.z-q.z)>.3))||route[0]||preferred;}
