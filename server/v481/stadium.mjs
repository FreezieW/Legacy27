// V48.1 renderer-only patch. Preserve visible geometry and event timing.
export function patchV481Stadium(html){
 const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);
 if(start<0||end<=start)throw Error('Missing V48 renderer');
 let source=html.slice(start,end);
 const rep=(a,b)=>{if(source.split(a).length!==2)throw Error('V48.1 stadium anchor: '+a.slice(0,120));source=source.replace(a,()=>b);};
 const helper=' function v481Planes(pv){\n  if(!pv||pv.length!==16)return null;\n  const out=[];for(const k of [0,1,2])for(const s of [-1,1])out.push([pv[3]+s*pv[k],pv[7]+s*pv[4+k],pv[11]+s*pv[8+k],pv[15]+s*pv[12+k]]);return out;\n }\n function v481Visible(g,x,y,z,hx,hy,hz){\n  const planes=g.v481CrowdPlanes;if(!planes)return true;\n  for(const p of planes)if(p[0]*x+p[1]*y+p[2]*z+p[3]+Math.abs(p[0])*hx+Math.abs(p[1])*hy+Math.abs(p[2])*hz<0)return false;return true;\n }\n';
 const person=' function person(g,x,y,z,u,t,i,detail,energy,heading=0,run=false,shirtOverride=null){';
 rep(person,helper+person);
 rep("const r=this.r;r.layer=3;this.v4664Stadium(this.v440Batch);","const r=this.r;r.layer=3;this.v481CrowdPlanes=v481Planes(r.pv);this.v440Stats.culledPeople=0;this.v4664Stadium(this.v440Batch);");
 // Whole row chunks, conservative radius along the varying coordinate.
 rep("if(m.blocks&&visible)for(let row=0;row<rows;row++)for(let j=0;j<cols;j++){","if(m.blocks&&visible)for(let row=0;row<rows;row++)for(let j=0;j<cols;j++){if(j%8===0){const count=Math.min(8,cols-j),tier=Math.round(row*7/Math.max(1,rows-1)),cx=s*(FIELD_X+8.3+tier*2.15),cy=1.5+tier*.72+1.15,cz=-47+(j+count*.5)*94/cols;if(!v481Visible(this,cx,cy,cz,1.8,1.8,count*47/cols+1.8)){this.v440Stats.culledPeople+=count;j+=count-1;continue;}}");
 rep("const n=budget.sideCols;for(let j=0;j<n;j++){","const n=budget.sideCols;for(let j=0;j<n;j++){if(j%8===0){const count=Math.min(8,n-j),tier=Math.round(row*7/Math.max(1,budget.sideRows-1)),cx=-FIELD_X+(j+count*.5)*PITCH.length/n,cy=1.5+tier*.72+1.15,cz=edge*(FIELD_Z+5.2+tier*2.15);if(!v481Visible(this,cx,cy,cz,count*PITCH.length/n*.5+1.8,1.8,1.8)){this.v440Stats.culledPeople+=count;j+=count-1;continue;}}");
 // Cache immutable opaque colors. Transparent smoke/flare colors stay local.
 rep("const rgba=(c,a=1)=>color(c,a);","const v481Colors=new Map();const rgba=(c,a=1)=>{if(a!==1)return color(c,a);let v=v481Colors.get(c);if(!v){v=color(c,a);if(v481Colors.size>=128)v481Colors.clear();v481Colors.set(c,v);}return v;};");
 rep("const g=r.gl,{ext,p,loc,buffer,pv}=state,transparent=commands.filter(a=>a[7][3]!==1);","const g=r.gl,{ext,p,loc,buffer,pv}=state,buckets=state.v481Buckets||(state.v481Buckets={cube:[],sphere:[],cyl:[],crowdHead:[],crowdBody:[],transparent:[]}),transparent=buckets.transparent;for(const list of Object.values(buckets))list.length=0;for(const a of commands){const list=a[7][3]===1?buckets[a[0]]:transparent;if(list)list.push(a);else r.draw(...a);}");
 rep("const list=commands.filter(a=>a[0]===mesh&&a[7][3]===1),m=r.meshes[mesh];","const list=buckets[mesh],m=r.meshes[mesh];");
 // Preserve distance ordering; calculate depth once, not in every comparator.
 rep("transparent.sort((a,b)=>Math.hypot(b[1]-camera.x,b[2]-camera.y,b[3]-camera.z)-Math.hypot(a[1]-camera.x,a[2]-camera.y,a[3]-camera.z));","for(const a of transparent)a[9]=(a[1]-camera.x)**2+(a[2]-camera.y)**2+(a[3]-camera.z)**2;transparent.sort((a,b)=>b[9]-a[9]);");
 // Do not retain frame commands or material references across matches.
 // Do not append the cached sort key to the renderer draw argument list.
 rep("for(const a of transparent)r.draw(...a);game.v440Stats.drawCalls=game.v440Stats.batches+transparent.length;","for(const a of transparent)r.draw(...a.slice(0,9));game.v440Stats.drawCalls=game.v440Stats.batches+transparent.length;for(const list of Object.values(buckets))list.length=0;");
 return html.slice(0,start)+source+html.slice(end);
}
