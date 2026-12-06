// Reusable, self-contained vector material and frame assets; no player data or external logos.
export const styles={
 gold:{colors:['#fff0ad','#b17a24','#ffe49a','#7f4914'],rim:['#fff2bf','#bc8a39','#ffe3a0'],ink:'#21170a',form:'standard'},
 silver:{colors:['#f4f7fb','#75818f','#dce5ef','#526171'],rim:['#fff','#7e8d9c','#dce7ed'],ink:'#111921',form:'standard'},
 bronze:{colors:['#f3c1a0','#a45a3a','#d9976f','#6c3021'],rim:['#ffe0bd','#a76642','#f4bd96'],ink:'#2a160f',form:'standard'},
 totw:{colors:['#1b1b1e','#030406','#28251c','#101010'],rim:['#fff0a7','#a67b27','#ffe7a2'],ink:'#fbe4a2',form:'ornate',accent:'#d5a945'},
 hero:{colors:['#46116d','#180b2d','#7431a6','#240d3a'],rim:['#f2caff','#b02fff','#ffa94d'],ink:'#fff4ff',form:'ornate',accent:'#ff8b21'},
 icon:{colors:['#fffef6','#d9d4c7','#f7f5eb','#c4bcb0'],rim:['#fff3c6','#a57b35','#f8e2a2'],ink:'#2b2417',form:'ornate',accent:'#be9956'},
 'potm-pl':{colors:['#3a126a','#11051f','#7023a9','#230b45'],rim:['#e9b4ff','#a832ff','#f2d5ff'],ink:'#fff5ff',form:'potm',accent:'#b94dff',motif:'crown'},
 'potm-ll':{colors:['#37290f','#100e0b','#73501b','#1c160b'],rim:['#fff3b4','#d29a32','#ffe088'],ink:'#fff0c1',form:'potm',accent:'#d9a334',motif:'spain'},
 'potm-bl':{colors:['#6d0b1c','#20070d','#b51228','#360a0d'],rim:['#ffd4d7','#ee1d42','#ff9aa7'],ink:'#fff1ed',form:'potm',accent:'#f32b48',motif:'stadium'},
 'potm-sa':{colors:['#0b3474','#030d26','#124eaf','#081c49'],rim:['#c6ecff','#1683ff','#81c9ff'],ink:'#f1f8ff',form:'potm',accent:'#248dff',motif:'italy'},
 'potm-l1':{colors:['#681340','#200714','#a01462','#3a0926'],rim:['#ffd3ef','#ee288f','#ffa3ce'],ink:'#fff2f8',form:'potm',accent:'#ff429d',motif:'france'},
 forgotten:{colors:['#431a24','#170f16','#702838','#193f42'],rim:['#fff0bf','#a97a32','#f5d894'],ink:'#f4d18e',form:'ornate',accent:'#427b79',motif:'laurel'}
};
const forms={
 standard:'M120 4 Q180 4 205 23 L236 43 Q232 58 236 70 V340 Q236 360 215 370 L148 392 Q130 400 120 412 Q108 400 92 392 L25 370 Q4 360 4 340V70 Q8 58 4 43 L35 23 Q60 4 120 4Z',
 ornate:'M120 3 Q130 23 146 12 Q163 26 181 19 L231 45 236 45V340 Q236 360 215 370 L148 393 Q130 400 120 412 Q108 400 92 393 L25 370 Q4 360 4 340V45L9 45 59 19 Q77 26 94 12 Q110 23 120 3Z',
 potm:'M120 4 Q163 8 192 29 L236 51V342 Q236 362 214 372 L147 393 Q128 403 120 412 Q112 403 93 393 L26 372 Q4 362 4 342V51L48 29Q77 8 120 4Z'
};
function motif(type,color){
 const base='fill="none" stroke="'+color+'" stroke-width="2.7" opacity=".34"';
 if(type==='crown')return '<g '+base+'><path d="M142 111 134 77 156 92 174 61 188 92 216 75 207 111Z M145 119H205"/><path d="M162 130Q180 119 197 130L190 160 174 169 157 160Z"/></g>';
 if(type==='spain')return '<g '+base+'><path d="M137 159V95h17V78h12V95h17V67h12V95h17v64M134 160h82M143 95V73l7-12 8 12M187 67V53l7-9 7 9"/><path d="M145 160v-30q9-22 18 0v30M188 160v-30q9-22 18 0v30"/></g>';
 if(type==='stadium')return '<g '+base+'><ellipse cx="176" cy="106" rx="70" ry="31"/><ellipse cx="176" cy="106" rx="53" ry="19"/><path d="M106 106v35q70 40 140 0v-35M118 131l12 28m19-20 9 27m21-26v30m23-32-8 26m24-33-10 22"/></g>';
 if(type==='italy')return '<g '+base+'><path d="M129 155V96l13-14 78 17v56Z M130 116l90 13M130 137l90 12"/>'+[144,169,194].map(x=>'<path d="M'+x+' 107v-7q8-11 16 2v10 M'+x+' 135v-8q8-11 16 2v10 M'+x+' 155v-7q8-11 16 2v8"/>').join('')+'</g>';
 if(type==='france')return '<g '+base+'><path d="M181 53h3l4 40 12 39 22 34h-17l-15-23h-15l-15 23h-17l22-34 12-39Z M161 132h43M174 103h17M155 156h55M167 145l31 12m-5-12-29 12"/></g>';
 if(type==='laurel'){let leaves='';for(let i=0;i<8;i++){let x=179+Math.sin(i/8*Math.PI*.85)*31,y=207-i*16;leaves+='<ellipse cx="'+x+'" cy="'+y+'" rx="5" ry="12" transform="rotate('+(38-i*7)+' '+x+' '+y+')" fill="#c6a463" opacity=".76"/><ellipse cx="'+(x-12)+'" cy="'+(y-3)+'" rx="5" ry="11" transform="rotate(-48 '+(x-12)+' '+(y-3)+')" fill="#d7bb7f" opacity=".65"/>';}return '<g><path d="M166 220Q222 176 199 81" stroke="#c7a361" stroke-width="2" fill="none"/>'+leaves+'<path d="M102 394l18-14 18 14m-18-14v20m-11-8 11 8 11-8" stroke="#e0c58a" stroke-width="2" fill="none"/></g>';}
 return '';
}
export function svgDesign(key){
 const s=styles[key];if(!s)throw Error('Unknown card design');
 const shape=forms[s.form],isMetal=s.form==='standard',isLight=isMetal||key==='icon',accent=s.accent||s.colors[2];
 const shards=Array.from({length:11},(_,i)=>{const x=-130+i*48,y=75+(i%3)*49;return '<path d="M'+x+' '+(y+90)+'l240 -150 34 8 -240 160Z" fill="'+(i%3===0?accent:s.colors[(i+2)%4])+'" opacity="'+(i%3===0?.37:.16)+'"/>';}).join('');
 const facets=Array.from({length:22},(_,i)=>{const x=(i*67)%280-20,y=(i*89)%410;return '<path d="M'+x+' '+y+'l'+(25+i%5*11)+' -'+(17+i%4*10)+' 21 32Z" fill="'+(i%2?'#ffffff':'#000000')+'" opacity="'+(isLight?.075:.10)+'"/>';}).join('');
 const veins=key==='icon'?Array.from({length:9},(_,i)=>'<path d="M'+(-40+i*40)+' 0l38 55 -12 35 62 45 -16 70 70 65 10 110" stroke="#9e9177" stroke-width="'+(i%3+0.6)+'" opacity=".22" fill="none"/>').join(''):'';
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 416" aria-hidden="true"><defs><linearGradient id="material" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+s.colors[0]+'"/><stop offset=".27" stop-color="'+s.colors[2]+'"/><stop offset=".58" stop-color="'+s.colors[1]+'"/><stop offset=".82" stop-color="'+s.colors[3]+'"/><stop offset="1" stop-color="'+s.colors[2]+'"/></linearGradient><linearGradient id="rim" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="'+s.rim[0]+'"/><stop offset=".27" stop-color="'+s.rim[1]+'"/><stop offset=".51" stop-color="'+s.rim[2]+'"/><stop offset=".76" stop-color="'+s.rim[1]+'"/><stop offset="1" stop-color="'+s.rim[0]+'"/></linearGradient><pattern id="grain" width="13" height="13" patternUnits="userSpaceOnUse"><path d="M0 13 13 0M-4 9 9-4" stroke="#fff" stroke-opacity=".065" stroke-width=".6"/><path d="M1 4h1m6 5h1m2-7h1" stroke="#000" stroke-opacity=".12" stroke-width=".6"/></pattern><linearGradient id="shine"><stop stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="clip"><path d="'+shape+'"/></clipPath></defs><g clip-path="url(#clip)"><path d="'+shape+'" fill="url(#material)"/>'+shards+facets+veins+'<path d="M0 124 240 0v29L0 166Z" fill="url(#shine)"/><path d="M0 252 240 199V416H0Z" fill="'+(isLight?s.colors[0]:s.colors[1])+'" opacity=".65"/><path d="M0 264H240M0 308H240" stroke="'+s.rim[1]+'" stroke-opacity=".36" stroke-width="1"/><path d="M0 0H240V416H0Z" fill="url(#grain)"/>'+motif(s.motif,accent)+'</g><path d="'+shape+'" fill="none" stroke="'+s.rim[1]+'" stroke-width="7"/><path d="'+shape+'" fill="none" stroke="url(#rim)" stroke-width="3"/>'+(isMetal?'':'<path d="'+shape+'" transform="translate(6 7) scale(.95 .965)" fill="none" stroke="url(#rim)" stroke-width="2"/>')+'</svg>';
}
export const cardAssets=Object.fromEntries(Object.keys(styles).map(k=>[k+'.svg',svgDesign(k)]));
