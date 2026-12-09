// V48.4 architecture: visual coordinates only. No pitch, camera or simulation changes.
export function patchV484Stadium(html){
 const start=html.indexOf('/* LEGACY 27 — self-contained WebGL'),end=html.indexOf('</script>',start);
 if(start<0||end<=start)throw Error('V48.4 stadium renderer missing');
 let source=html.slice(start,end);
 const rep=(a,b,count=1)=>{if(source.split(a).length!==count+1)throw Error('V48.4 stadium anchor '+a.slice(0,100));source=source.split(a).join(b);};
 // Crowd and conservative row-frustum tests must use the identical terrace datum.
 rep('FIELD_X+8.3+tier*2.15','FIELD_X+14.3+tier*2.15+(tier>=4?3.2:0)',2);
 rep('FIELD_Z+5.2+tier*2.15','FIELD_Z+12.2+tier*2.15+(tier>=4?3.2:0)',2);
 rep('1.5+tier*.72','1.5+tier*.72+(tier>=4?1.1:0)',4);
 // Move physical ultra props and HTML banner projection together.
 rep('FIELD_X+12.6+(i%2)*2.15','FIELD_X+18.6+(i%2)*2.15',2);
 rep('FIELD_X+6.94','FIELD_X+12.94');
 rep('FIELD_X+6.86','FIELD_X+12.86');
 rep('first=end?8.3:5.2','first=end?14.3:12.2');
 rep('draw(end?4.5:1.0,.38,0,.5,.75,length,board);',
     'const ringLength=end?FIELD_Z*2+24.4:FIELD_X*2+28.6;\n   draw(first*.5,-.09,0,first,.15,ringLength,color("#4b5557"));\n   draw(first-1.05,.38,0,1.8,.74,length,color("#556165"));\n   draw(end?4.5:1.6,.38,0,.38,.75,length,board);\n   draw(end?5.4:2.5,-.002,0,.15,.02,length,color("#acb9b8"));');
 rep('const at=first+row*2.15,top=1.5+row*.72;',
     'const at=first+row*2.15+(row>=4?3.2:0),top=1.5+row*.72+(row>=4?1.1:0);');
 rep('draw(first+15.9,4.0,0,.6,8,length,dark);',
     'const aisleAt=first+3*2.15+2.67;\n   draw(aisleAt,1.83,0,3.2,3.66,length,dark);\n   draw(aisleAt,3.69,0,3.2,.06,length,step);\n   draw(aisleAt-1.35,4.07,0,.16,.72,length,trim);\n   for(const a of [-.31,0,.31])draw(aisleAt+1.5,4.23,a*length,.2,1.08,2.4,dark);\n   draw(first+19.1,4.55,0,.6,9.1,length,dark);');
 rep('draw(first+16.2,8.7,0,3.8,.24,length+1,step);',
     'draw(first+19.4,9.8,0,3.8,.24,length+1,step);\n   draw(first+19.6,12.25,0,6.0,.35,length+2,dark);\n   draw(first+16.7,12.04,0,.24,.3,length+2,trim);');
 rep('draw(first+14.6,8.78,0,.22,.13,length,trim);','draw(first+17.8,9.88,0,.22,.13,length,trim);');
 rep('draw(first+16.0,7.3,a*length,.23,3.0,.24,trim);','draw(first+19.2,10.96,a*length,.23,2.35,.24,trim);');
 rep('draw(first+14.2,8.5,a*length,.25,.25,3.4,color(\'#d6e5e8\'));','draw(first+17.4,9.6,a*length,.25,.25,3.4,color(\'#d6e5e8\'));');
 rep('if(!end)draw(first-.98,.64,-18,1.2,1.2,5.2,dark);',
     'if(!end)for(const a of [-17,17]){draw(first-3.5,.38,a,1.45,.76,6.5,dark);draw(first-4.1,.95,a,.20,1.14,6.5,step);draw(first-3.5,1.78,a,1.65,.17,6.8,trim);for(const b of [-3.1,3.1])draw(first-4.12,1.31,a+b,.13,.86,.13,dark);}\n   for(const a of [-.31,0,.31]){draw(first-1.0,.8,a*length,.16,1.6,2.2,dark);draw(first-1.1,1.65,a*length,.3,.2,2.55,trim);}');
 // Keep the original cutaway mechanism and V48.3 cached stand geometry.
 return html.slice(0,start)+source+html.slice(end);
}
